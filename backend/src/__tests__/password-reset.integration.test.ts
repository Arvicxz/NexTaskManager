import { PrismaClient } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { hashToken } from '../modules/auth/password-reset.service.js'

const url = process.env.TEST_DATABASE_URL
const EMAIL = 'reset@t.com'
const OLD = 'chuva-forte-sobre-a-serra'
const NEW = 'novaSenha456'

describe.skipIf(!url)('Recuperação de senha (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let sent: { to: string; url: string }[]

  beforeAll(async () => {
    sent = []
    app = await buildApp({
      logger: false,
      mailer: { sendPasswordReset: async (to, resetUrl) => void sent.push({ to, url: resetUrl }) },
    })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  const agent = () => supertest.agent(app.server)
  const tokenOf = (u: string) => new URL(u).searchParams.get('token')!

  beforeEach(async () => {
    sent.length = 0
    await agent().post('/api/auth/register').send({ name: 'R', email: EMAIL, password: OLD })
  })

  const forgot = (email = EMAIL) => agent().post('/api/auth/forgot-password').send({ email })
  const reset = (token: string, password = NEW) =>
    agent().post('/api/auth/reset-password').send({ token, password })
  const login = (password: string) => agent().post('/api/auth/login').send({ email: EMAIL, password })

  async function requestToken() {
    await forgot()
    return tokenOf(sent[sent.length - 1].url)
  }

  it('solicitação: resposta idêntica para email existente e inexistente; só o existente recebe email', async () => {
    const a = await forgot(EMAIL)
    const b = await forgot('ninguem@t.com')
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(b.body).toEqual(a.body)
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe(EMAIL)
  })

  it('armazena somente o hash do token (nunca o token em claro)', async () => {
    const token = await requestToken()
    expect(token.length).toBeGreaterThanOrEqual(40)
    const rows = await prisma.passwordResetToken.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0].tokenHash).toBe(hashToken(token))
    expect(rows[0].tokenHash).not.toBe(token)
    expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  it('tokens são aleatórios e únicos; um novo pedido invalida o anterior', async () => {
    const t1 = await requestToken()
    const t2 = await requestToken()
    expect(t1).not.toBe(t2)
    expect((await reset(t1)).status).toBe(400)
    expect((await reset(t2)).status).toBe(200)
  })

  it('reset: troca a senha; a antiga deixa de funcionar e a nova funciona', async () => {
    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)
    expect((await login(OLD)).status).toBe(401)
    expect((await login(NEW)).status).toBe(200)
  })

  it('token é de uso único', async () => {
    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)
    expect((await reset(token, 'outraSenha789')).status).toBe(400)
    expect((await login(NEW)).status).toBe(200)
  })

  it('token expirado é rejeitado e a senha não muda', async () => {
    const token = await requestToken()
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    expect((await reset(token)).status).toBe(400)
    expect((await login(OLD)).status).toBe(200)
  })

  it('token inexistente/forjado e senha curta: 400', async () => {
    expect((await reset('x'.repeat(43))).status).toBe(400)
    const token = await requestToken()
    expect((await reset(token, 'curta')).status).toBe(400)
    expect((await login(OLD)).status).toBe(200) // token continua válido após erro de validação
  })

  it('troca de senha encerra TODAS as sessões ativas (401)', async () => {
    const s1 = agent()
    const s2 = agent()
    await s1.post('/api/auth/login').send({ email: EMAIL, password: OLD })
    await s2.post('/api/auth/login').send({ email: EMAIL, password: OLD })
    expect((await s1.get('/api/auth/me')).status).toBe(200)

    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)

    expect((await s1.get('/api/auth/me')).status).toBe(401)
    expect((await s2.get('/api/auth/me')).status).toBe(401)
  })

  it('uso concorrente do mesmo token: só um reset vence', async () => {
    const token = await requestToken()
    const results = await Promise.all([reset(token, 'lua-cheia-no-sertao-A'), reset(token, 'lua-cheia-no-sertao-B')])
    expect(results.map((r) => r.status).sort()).toEqual([200, 400])
  })

  it('rate limit: por email não envia além do máximo; por IP devolve 429', async () => {
    for (let i = 0; i < 5; i++) await forgot()
    expect(sent).toHaveLength(3) // passwordResetEmail.max = 3, excedentes respondem 200 sem enviar
    const res = await forgot()
    expect(res.status).toBe(429) // 6º pedido do mesmo IP (passwordResetIp.max = 5)
  })
})
