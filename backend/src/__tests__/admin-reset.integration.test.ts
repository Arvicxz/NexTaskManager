import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// URL do banco de teste, senha inicial e senha nova
const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'
const NEW = 'novaSenha456'

// App SEM mailer: o único caminho de recuperação é o reset assistido por ADMIN
describe.skipIf(!url)('Reset de senha assistido por ADMIN (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // IDs do admin e do usuário comum criados em cada teste
  let ids: { admin: string; user: string }

  // Sobe o app e conecta o Prisma uma vez para o arquivo
  beforeAll(async () => {
    app = await buildApp({ logger: false })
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
  // Helper: loga com o email dado e devolve o agent
  const loginAs = async (email: string) => {
    const a = agent()
    expect((await a.post('/api/auth/login').send({ email, password: PASS })).status).toBe(200)
    return a
  }
  // Helper: tira o token da URL do link de reset
  const tokenOf = (u: string) => new URL(u).searchParams.get('token')!

  // Prepara: cria um ADMIN e um MEMBER
  beforeEach(async () => {
    const hash = await bcrypt.hash(PASS, 4)
    const admin = await prisma.user.create({ data: { name: 'Adm', email: 'adm@t.com', role: 'ADMIN', password: hash } })
    const user = await prisma.user.create({ data: { name: 'Usr', email: 'usr@t.com', role: 'MEMBER', password: hash } })
    ids = { admin: admin.id, user: user.id }
  })

  // Garante resposta igual para email existente ou não, sem gerar token
  it('forgot-password sem mailer: resposta genérica, registra pedido só para email existente', async () => {
    // Executa: pede reset para email existente e inexistente
    const a = await agent().post('/api/auth/forgot-password').send({ email: 'usr@t.com' })
    const b = await agent().post('/api/auth/forgot-password').send({ email: 'ninguem@t.com' })
    // Verifica: mesma resposta nos dois casos
    expect(a.status).toBe(200)
    expect(b.body).toEqual(a.body)
    // Verifica: só um pedido salvo e nenhum token
    expect(await prisma.passwordResetRequest.count()).toBe(1)
    expect(await prisma.passwordResetToken.count()).toBe(0) // nenhum token sem ADMIN
  })

  // Garante que pedir várias vezes gera um pedido só
  it('pedidos repetidos não duplicam', async () => {
    for (let i = 0; i < 3; i++) await agent().post('/api/auth/forgot-password').send({ email: 'usr@t.com' })
    expect(await prisma.passwordResetRequest.count()).toBe(1)
  })

  // Garante o fluxo completo: pedido, link do admin e troca de senha
  it('ADMIN lista pedidos, gera link e o usuário troca a senha; pedido some e sessões caem', async () => {
    // Prepara: usuário pede reset; admin e usuário logados
    await agent().post('/api/auth/forgot-password').send({ email: 'usr@t.com' })
    const admin = await loginAs('adm@t.com')
    const userSession = await loginAs('usr@t.com')

    // Verifica: admin vê o pedido do usuário
    const list = await admin.get('/api/users/reset-requests')
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(1)
    expect(list.body[0].user).toMatchObject({ id: ids.user, email: 'usr@t.com' })

    // Executa: admin gera o link; o pedido sai da lista
    const link = await admin.post(`/api/users/${ids.user}/reset-link`)
    expect(link.status).toBe(200)
    const token = tokenOf(link.body.url)
    expect(link.body.url).toContain('/reset-password?token=')
    expect((await admin.get('/api/users/reset-requests')).body).toHaveLength(0)

    // token só em hash no banco
    const row = await prisma.passwordResetToken.findFirstOrThrow()
    expect(row.tokenHash).not.toBe(token)

    // Executa: usuário troca a senha com o token
    const res = await agent().post('/api/auth/reset-password').send({ token, password: NEW })
    expect(res.status).toBe(200)
    // Verifica: sessão antiga caiu e a senha nova funciona
    expect((await userSession.get('/api/auth/me')).status).toBe(401)
    expect((await agent().post('/api/auth/login').send({ email: 'usr@t.com', password: NEW })).status).toBe(200)
    // uso único
    expect((await agent().post('/api/auth/reset-password').send({ token, password: 'outra12345' })).status).toBe(400)
  })

  // Garante que só ADMIN acessa a lista e gera links
  it('não-ADMIN não lista pedidos nem gera link (403) e nada é criado', async () => {
    const user = await loginAs('usr@t.com')
    expect((await user.get('/api/users/reset-requests')).status).toBe(403)
    expect((await user.post(`/api/users/${ids.admin}/reset-link`)).status).toBe(403)
    expect(await prisma.passwordResetToken.count()).toBe(0)
  })

  // Garante 401 sem login e 404 para usuário que não existe
  it('sem sessão: 401; usuário inexistente: 404', async () => {
    expect((await agent().post(`/api/users/${ids.user}/reset-link`)).status).toBe(401)
    const admin = await loginAs('adm@t.com')
    const res = await admin.post('/api/users/00000000-0000-0000-0000-000000000000/reset-link')
    expect(res.status).toBe(404)
  })

  // Garante que só o link mais recente vale
  it('novo link do ADMIN invalida o anterior', async () => {
    // Prepara: admin gera dois links seguidos
    const admin = await loginAs('adm@t.com')
    const t1 = tokenOf((await admin.post(`/api/users/${ids.user}/reset-link`)).body.url)
    const t2 = tokenOf((await admin.post(`/api/users/${ids.user}/reset-link`)).body.url)
    // Verifica: o primeiro falha e o segundo funciona
    expect((await agent().post('/api/auth/reset-password').send({ token: t1, password: NEW })).status).toBe(400)
    expect((await agent().post('/api/auth/reset-password').send({ token: t2, password: NEW })).status).toBe(200)
  })
})
