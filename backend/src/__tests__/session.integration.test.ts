import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import { Redis } from 'ioredis'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// URL do banco de teste, senha padrão e User-Agent padrão
const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'
const UA = 'Mozilla/5.0 (Teste) Navegador/1.0'

// Testa a política de sessões: rotação, expiração, roubo e revogação
describe.skipIf(!url)('Gerenciamento de sessões (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // Redis direto, para ler e alterar as sessões salvas
  let redis: Redis
  // IDs do admin e do usuário comum
  let ids: { admin: string; user: string }

  // Sobe o app e conecta Prisma e Redis uma vez para o arquivo
  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
    redis = new Redis(process.env.REDIS_URL!)
  })
  // Fecha banco, Redis e app no fim
  afterAll(async () => {
    await prisma.$disconnect()
    await redis.quit()
    await app.close()
  })

  // Prepara: cria um ADMIN e um MEMBER
  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    const admin = await prisma.user.create({ data: { name: 'Adm', email: 'adm@t.com', role: 'ADMIN', password } })
    const user = await prisma.user.create({ data: { name: 'Usr', email: 'usr@t.com', role: 'MEMBER', password } })
    ids = { admin: admin.id, user: user.id }
  })

  /** Login "manual": devolve só o cookie, para poder reutilizá-lo (ou um antigo) à mão. */
  const login = async (email = 'usr@t.com', ua = UA, cookie?: string) => {
    const r = await supertest(app.server)
      .post('/api/auth/login')
      .set('User-Agent', ua)
      .set(cookie ? { Cookie: cookie } : {})
      .send({ email, password: PASS })
    expect(r.status).toBe(200)
    return (r.headers['set-cookie'] as unknown as string[])[0].split(';')[0]
  }
  // Helper: chama /me com o cookie e User-Agent dados
  const me = (cookie: string, ua = UA) => supertest(app.server).get('/api/auth/me').set({ Cookie: cookie, 'User-Agent': ua })
  // Helper: descobre a chave da sessão no Redis a partir do cookie
  const sessionKey = async (cookie: string) => {
    // Formato do cookie: @fastify/session:v1.<base64url([id, token])>.<assinatura>
    const [sid] = JSON.parse(Buffer.from(cookie.split('=')[1].split('.')[1], 'base64url').toString())
    return `sess:${sid}`
  }
  // Helper: altera campos da sessão salva no Redis
  const patchSession = async (cookie: string, patch: Record<string, unknown>) => {
    const key = await sessionKey(cookie)
    const data = JSON.parse((await redis.get(key))!)
    await redis.set(key, JSON.stringify({ ...data, ...patch }), 'EX', 600)
  }
  // Helper: busca os logs de auditoria de uma ação
  const audits = (action: string) => prisma.auditLog.findMany({ where: { action } })

  // Garante que cada login gera um novo ID e o cookie antigo morre
  it('login rotaciona o ID: cookie anterior (inclusive o do atacante) deixa de valer', async () => {
    const first = await login()
    expect((await me(first)).status).toBe(200)
    const second = await login('usr@t.com', UA, first) // novo login enviando o cookie antigo
    // Verifica: cookie novo vale, o antigo não
    expect(second).not.toBe(first)
    expect((await me(second)).status).toBe(200)
    expect((await me(first)).status).toBe(401)
  })

  // Garante que o cookie não serve mais depois do logout
  it('logout invalida o cookie: reutilizá-lo falha', async () => {
    const c = await login()
    await supertest(app.server).post('/api/auth/logout').set({ Cookie: c, 'User-Agent': UA })
    expect((await me(c)).status).toBe(401)
  })

  // Garante que a sessão expira após 30 min parada
  it('expiração por inatividade', async () => {
    // Prepara: último uso há 31 minutos
    const c = await login()
    await patchSession(c, { lastSeen: Date.now() - 31 * 60_000 })
    // Verifica: 401 e motivo idle_timeout na auditoria
    expect((await me(c)).status).toBe(401)
    expect((await audits('SESSION_EXPIRED'))[0].metadata).toEqual({ reason: 'idle_timeout' })
    expect((await me(c)).status).toBe(401) // sessão destruída
  })

  // Garante que a sessão expira após 12h, mesmo em uso
  it('expiração absoluta, mesmo com uso contínuo', async () => {
    // Prepara: sessão criada há 13 horas
    const c = await login()
    await patchSession(c, { createdAt: Date.now() - 13 * 3_600_000 })
    // Verifica: 401 e motivo absolute_timeout
    expect((await me(c)).status).toBe(401)
    expect((await audits('SESSION_EXPIRED'))[0].metadata).toEqual({ reason: 'absolute_timeout' })
  })

  // Garante que sessão sem createdAt/lastSeen é recusada
  it('sessão sem os campos da política (legada) é recusada', async () => {
    const c = await login()
    await patchSession(c, { createdAt: null, lastSeen: null })
    expect((await me(c)).status).toBe(401)
  })

  // Garante que User-Agent trocado derruba todas as sessões do usuário
  it('User-Agent diferente = possível roubo: revoga TODAS as sessões do usuário', async () => {
    // Prepara: duas sessões, com User-Agents diferentes
    const stolen = await login()
    const other = await login('usr@t.com', 'Outro/2.0')
    // Executa: usa o cookie com outro User-Agent
    expect((await me(stolen, 'Atacante/9.9')).status).toBe(401)
    // Verifica: suspeita de roubo auditada
    const [evt] = await audits('SESSION_SUSPECTED_THEFT')
    expect(evt).toMatchObject({ outcome: 'DENIED', actorUserId: ids.user })
    expect((await me(other, 'Outro/2.0')).status).toBe(401) // sessão legítima também cai
    expect((await me(stolen)).status).toBe(401) // e o cookie roubado não volta a valer
  })

  // Garante que troca de IP só gera log
  it('mudança de IP só é registrada, sem derrubar a sessão', async () => {
    const c = await login()
    await patchSession(c, { ip: '203.0.113.9' })
    expect((await me(c)).status).toBe(200)
    expect((await audits('SESSION_IP_CHANGE'))).toHaveLength(1)
  })

  // Garante que o admin derruba todas as sessões de outro usuário
  it('revogação global: logout-all e ADMIN revogando outro usuário', async () => {
    // Prepara: duas sessões do usuário e uma do admin
    const a = await login()
    const b = await login()
    const admin = await login('adm@t.com')
    // Executa: admin revoga as sessões do usuário
    const r = await supertest(app.server).post(`/api/users/${ids.user}/revoke-sessions`).set({ Cookie: admin, 'User-Agent': UA })
    // Verifica: sessões do usuário caem; a do admin continua
    expect(r.status).toBe(204)
    expect((await me(a)).status).toBe(401)
    expect((await me(b)).status).toBe(401)
    expect((await me(admin)).status).toBe(200)

    // Verifica: usuário comum não pode revogar sessões de outro
    const denied = await login()
    expect((await supertest(app.server).post(`/api/users/${ids.admin}/revoke-sessions`).set({ Cookie: denied, 'User-Agent': UA })).status).toBe(403)
  })

  // Garante que redefinir a senha derruba as sessões abertas
  it('troca de senha invalida sessões abertas', async () => {
    // Prepara: usuário logado; admin gera link de reset
    const c = await login()
    const adm = await login('adm@t.com')
    const link = await supertest(app.server).post(`/api/users/${ids.user}/reset-link`).set({ Cookie: adm, 'User-Agent': UA })
    const token = new URL(link.body.url).searchParams.get('token')!
    // Executa: redefine a senha com o token
    expect((await supertest(app.server).post('/api/auth/reset-password').send({ token, password: 'novaSenha456' })).status).toBe(200)
    // Verifica: sessão antiga caiu
    expect((await me(c)).status).toBe(401)
  })
})
