import { PrismaClient } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { hashToken } from '../modules/auth/password-reset.service.js'

// URL do banco de teste, email do usuário e senhas antiga/nova
const url = process.env.TEST_DATABASE_URL
const EMAIL = 'reset@t.com'
const OLD = 'chuva-forte-sobre-a-serra'
const NEW = 'novaSenha456'

// Testa o "esqueci minha senha" com envio de e-mail (só com banco)
describe.skipIf(!url)('Recuperação de senha (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // E-mails "enviados" pelo mailer falso
  let sent: { to: string; url: string }[]

  // Sobe o app com um mailer falso que só guarda os envios
  beforeAll(async () => {
    sent = []
    app = await buildApp({
      logger: false,
      mailer: { sendPasswordReset: async (to, resetUrl) => void sent.push({ to, url: resetUrl }) },
    })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  // Fecha banco e app no fim
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  // Helper: novo cliente HTTP com cookies próprios
  const agent = () => supertest.agent(app.server)
  // Helper: tira o token da URL do link de reset
  const tokenOf = (u: string) => new URL(u).searchParams.get('token')!

  // Prepara: zera os envios e cadastra o usuário
  beforeEach(async () => {
    sent.length = 0
    await agent().post('/api/auth/register').send({ name: 'R', email: EMAIL, password: OLD })
  })

  // Helper: pede o reset para o email
  const forgot = (email = EMAIL) => agent().post('/api/auth/forgot-password').send({ email })
  // Helper: redefine a senha com o token
  const reset = (token: string, password = NEW) =>
    agent().post('/api/auth/reset-password').send({ token, password })
  // Helper: tenta logar com a senha dada
  const login = (password: string) => agent().post('/api/auth/login').send({ email: EMAIL, password })

  // Helper: pede o reset e devolve o token do último e-mail
  async function requestToken() {
    await forgot()
    return tokenOf(sent[sent.length - 1].url)
  }

  // Garante que a resposta não revela se o email existe
  it('solicitação: resposta idêntica para email existente e inexistente; só o existente recebe email', async () => {
    // Executa: pede reset para email existente e inexistente
    const a = await forgot(EMAIL)
    const b = await forgot('ninguem@t.com')
    // Verifica: respostas iguais
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(b.body).toEqual(a.body)
    // Verifica: só um e-mail, para o email existente
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe(EMAIL)
  })

  // Garante que o banco guarda só o hash do token, com validade futura
  it('armazena somente o hash do token (nunca o token em claro)', async () => {
    const token = await requestToken()
    expect(token.length).toBeGreaterThanOrEqual(40)
    const rows = await prisma.passwordResetToken.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0].tokenHash).toBe(hashToken(token))
    expect(rows[0].tokenHash).not.toBe(token)
    expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  // Garante tokens diferentes e que só o último vale
  it('tokens são aleatórios e únicos; um novo pedido invalida o anterior', async () => {
    const t1 = await requestToken()
    const t2 = await requestToken()
    expect(t1).not.toBe(t2)
    expect((await reset(t1)).status).toBe(400)
    expect((await reset(t2)).status).toBe(200)
  })

  // Garante que após o reset só a senha nova funciona
  it('reset: troca a senha; a antiga deixa de funcionar e a nova funciona', async () => {
    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)
    expect((await login(OLD)).status).toBe(401)
    expect((await login(NEW)).status).toBe(200)
  })

  // Garante que o token não pode ser usado duas vezes
  it('token é de uso único', async () => {
    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)
    expect((await reset(token, 'outraSenha789')).status).toBe(400)
    expect((await login(NEW)).status).toBe(200)
  })

  // Garante que token vencido não troca a senha
  it('token expirado é rejeitado e a senha não muda', async () => {
    // Prepara: força a expiração do token no banco
    const token = await requestToken()
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    // Verifica: reset falha e a senha antiga continua
    expect((await reset(token)).status).toBe(400)
    expect((await login(OLD)).status).toBe(200)
  })

  // Garante 400 para token falso e para senha curta
  it('token inexistente/forjado e senha curta: 400', async () => {
    expect((await reset('x'.repeat(43))).status).toBe(400)
    const token = await requestToken()
    expect((await reset(token, 'curta')).status).toBe(400)
    expect((await login(OLD)).status).toBe(200) // token continua válido após erro de validação
  })

  // Garante que o reset derruba todas as sessões abertas
  it('troca de senha encerra TODAS as sessões ativas (401)', async () => {
    // Prepara: duas sessões logadas
    const s1 = agent()
    const s2 = agent()
    await s1.post('/api/auth/login').send({ email: EMAIL, password: OLD })
    await s2.post('/api/auth/login').send({ email: EMAIL, password: OLD })
    expect((await s1.get('/api/auth/me')).status).toBe(200)

    // Executa: reset de senha
    const token = await requestToken()
    expect((await reset(token)).status).toBe(200)

    // Verifica: as duas sessões caíram
    expect((await s1.get('/api/auth/me')).status).toBe(401)
    expect((await s2.get('/api/auth/me')).status).toBe(401)
  })

  // Garante que dois resets ao mesmo tempo com o mesmo token: só um passa
  it('uso concorrente do mesmo token: só um reset vence', async () => {
    const token = await requestToken()
    const results = await Promise.all([reset(token, 'lua-cheia-no-sertao-A'), reset(token, 'lua-cheia-no-sertao-B')])
    expect(results.map((r) => r.status).sort()).toEqual([200, 400])
  })

  // Garante os limites de pedidos por email e por IP
  it('rate limit: por email não envia além do máximo; por IP devolve 429', async () => {
    // Executa: 5 pedidos para o mesmo email
    for (let i = 0; i < 5; i++) await forgot()
    expect(sent).toHaveLength(3) // passwordResetEmail.max = 3, excedentes respondem 200 sem enviar
    // Executa: mais um pedido do mesmo IP
    const res = await forgot()
    expect(res.status).toBe(429) // 6º pedido do mesmo IP (passwordResetIp.max = 5)
  })
})
