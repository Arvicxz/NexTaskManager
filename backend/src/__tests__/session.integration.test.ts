import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import { Redis } from 'ioredis'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'
const UA = 'Mozilla/5.0 (Teste) Navegador/1.0'

describe.skipIf(!url)('Gerenciamento de sessões (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let redis: Redis
  let ids: { admin: string; user: string }

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
    redis = new Redis(process.env.REDIS_URL!)
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await redis.quit()
    await app.close()
  })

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
  const me = (cookie: string, ua = UA) => supertest(app.server).get('/api/auth/me').set({ Cookie: cookie, 'User-Agent': ua })
  const sessionKey = async (cookie: string) => {
    // Formato do cookie: @fastify/session:v1.<base64url([id, token])>.<assinatura>
    const [sid] = JSON.parse(Buffer.from(cookie.split('=')[1].split('.')[1], 'base64url').toString())
    return `sess:${sid}`
  }
  const patchSession = async (cookie: string, patch: Record<string, unknown>) => {
    const key = await sessionKey(cookie)
    const data = JSON.parse((await redis.get(key))!)
    await redis.set(key, JSON.stringify({ ...data, ...patch }), 'EX', 600)
  }
  const audits = (action: string) => prisma.auditLog.findMany({ where: { action } })

  it('login rotaciona o ID: cookie anterior (inclusive o do atacante) deixa de valer', async () => {
    const first = await login()
    expect((await me(first)).status).toBe(200)
    const second = await login('usr@t.com', UA, first) // novo login enviando o cookie antigo
    expect(second).not.toBe(first)
    expect((await me(second)).status).toBe(200)
    expect((await me(first)).status).toBe(401)
  })

  it('logout invalida o cookie: reutilizá-lo falha', async () => {
    const c = await login()
    await supertest(app.server).post('/api/auth/logout').set({ Cookie: c, 'User-Agent': UA })
    expect((await me(c)).status).toBe(401)
  })

  it('expiração por inatividade', async () => {
    const c = await login()
    await patchSession(c, { lastSeen: Date.now() - 31 * 60_000 })
    expect((await me(c)).status).toBe(401)
    expect((await audits('SESSION_EXPIRED'))[0].metadata).toEqual({ reason: 'idle_timeout' })
    expect((await me(c)).status).toBe(401) // sessão destruída
  })

  it('expiração absoluta, mesmo com uso contínuo', async () => {
    const c = await login()
    await patchSession(c, { createdAt: Date.now() - 13 * 3_600_000 })
    expect((await me(c)).status).toBe(401)
    expect((await audits('SESSION_EXPIRED'))[0].metadata).toEqual({ reason: 'absolute_timeout' })
  })

  it('sessão sem os campos da política (legada) é recusada', async () => {
    const c = await login()
    await patchSession(c, { createdAt: null, lastSeen: null })
    expect((await me(c)).status).toBe(401)
  })

  it('User-Agent diferente = possível roubo: revoga TODAS as sessões do usuário', async () => {
    const stolen = await login()
    const other = await login('usr@t.com', 'Outro/2.0')
    expect((await me(stolen, 'Atacante/9.9')).status).toBe(401)
    const [evt] = await audits('SESSION_SUSPECTED_THEFT')
    expect(evt).toMatchObject({ outcome: 'DENIED', actorUserId: ids.user })
    expect((await me(other, 'Outro/2.0')).status).toBe(401) // sessão legítima também cai
    expect((await me(stolen)).status).toBe(401) // e o cookie roubado não volta a valer
  })

  it('mudança de IP só é registrada, sem derrubar a sessão', async () => {
    const c = await login()
    await patchSession(c, { ip: '203.0.113.9' })
    expect((await me(c)).status).toBe(200)
    expect((await audits('SESSION_IP_CHANGE'))).toHaveLength(1)
  })

  it('revogação global: logout-all e ADMIN revogando outro usuário', async () => {
    const a = await login()
    const b = await login()
    const admin = await login('adm@t.com')
    const r = await supertest(app.server).post(`/api/users/${ids.user}/revoke-sessions`).set({ Cookie: admin, 'User-Agent': UA })
    expect(r.status).toBe(204)
    expect((await me(a)).status).toBe(401)
    expect((await me(b)).status).toBe(401)
    expect((await me(admin)).status).toBe(200)

    const denied = await login()
    expect((await supertest(app.server).post(`/api/users/${ids.admin}/revoke-sessions`).set({ Cookie: denied, 'User-Agent': UA })).status).toBe(403)
  })

  it('troca de senha invalida sessões abertas', async () => {
    const c = await login()
    const adm = await login('adm@t.com')
    const link = await supertest(app.server).post(`/api/users/${ids.user}/reset-link`).set({ Cookie: adm, 'User-Agent': UA })
    const token = new URL(link.body.url).searchParams.get('token')!
    expect((await supertest(app.server).post('/api/auth/reset-password').send({ token, password: 'novaSenha456' })).status).toBe(200)
    expect((await me(c)).status).toBe(401)
  })
})
