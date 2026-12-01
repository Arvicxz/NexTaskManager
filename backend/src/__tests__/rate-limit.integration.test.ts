import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { limits } from '../security/rate-limit.js'

// URL do banco de teste
const url = process.env.TEST_DATABASE_URL

// Testa os limites de tentativas das rotas sensíveis (só com banco)
describe.skipIf(!url)('Rate limiting (integração)', () => {
  let app: FastifyInstance

  // Sobe o app uma vez para o arquivo
  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
  })
  // Fecha o app no fim
  afterAll(async () => {
    await app.close()
  })

  // Helper: novo cliente HTTP com cookies próprios
  const agent = () => supertest.agent(app.server)
  // Helper: cadastra um usuário com o email dado
  const register = (email: string, a = agent()) =>
    a.post('/api/auth/register').send({ name: 'U', email, password: 'chuva-forte-sobre-a-serra' })

  // Garante que muitas falhas no mesmo email bloqueiam até a senha certa
  it('login: após 5 falhas no mesmo email bloqueia com 429, mesmo com senha correta', async () => {
    // Prepara: cadastra e erra a senha até o limite
    await register('a@t.com')
    for (let i = 0; i < limits.loginEmail.max; i++) {
      const r = await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'errada' })
      expect(r.status).toBe(401)
    }
    // A (max+1)-ésima falha dispara o bloqueio; a seguinte já é 429
    await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'errada' })
    // Executa: tenta com a senha certa
    const blocked = await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'chuva-forte-sobre-a-serra' })
    // Verifica: 429 com Retry-After
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  // Garante que um login certo zera as falhas acumuladas
  it('login: sucesso zera o contador de falhas do email', async () => {
    // Prepara: erra até 1 antes do limite
    await register('b@t.com')
    for (let i = 0; i < limits.loginEmail.max - 1; i++) {
      await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'errada' })
    }
    // Executa: login certo
    const ok = await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'chuva-forte-sobre-a-serra' })
    expect(ok.status).toBe(200)
    // Verifica: pode errar de novo sem ser bloqueado (401, não 429)
    for (let i = 0; i < limits.loginEmail.max - 1; i++) {
      const r = await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'errada' })
      expect(r.status).toBe(401)
    }
  })

  // Garante que email que não existe também é bloqueado
  it('login: email inexistente também é limitado (sem revelar existência)', async () => {
    // Executa: passa do limite com email inexistente
    for (let i = 0; i <= limits.loginEmail.max; i++) {
      await agent().post('/api/auth/login').send({ email: 'ninguem@t.com', password: 'x' })
    }
    // Verifica: próxima tentativa recebe 429
    const r = await agent().post('/api/auth/login').send({ email: 'ninguem@t.com', password: 'x' })
    expect(r.status).toBe(429)
  })

  // Garante que trocar de email não escapa do limite por IP
  it('login: limite por IP bloqueia mesmo variando o email', async () => {
    let last = 0
    // Executa: uma tentativa por email, todas do mesmo IP
    for (let i = 0; i <= limits.loginIp.max; i++) {
      last = (await agent().post('/api/auth/login').send({ email: `u${i}@t.com`, password: 'x' })).status
    }
    // Verifica: a última foi bloqueada
    expect(last).toBe(429)
  })

  // Garante o limite de cadastros por IP
  it('cadastro: limite por IP (429 após o máximo)', async () => {
    // Executa: cadastra até o máximo, todos com 201
    for (let i = 0; i < limits.registerIp.max; i++) {
      expect((await register(`r${i}@t.com`)).status).toBe(201)
    }
    // Verifica: o seguinte é bloqueado
    expect((await register('extra@t.com')).status).toBe(429)
  })

  // Garante o limite de logouts por IP
  it('logout: limite por IP', async () => {
    let last = 0
    for (let i = 0; i <= limits.logoutIp.max; i++) {
      last = (await agent().post('/api/auth/logout')).status
    }
    expect(last).toBe(429)
  })

  // Garante o limite de logout-all por usuário
  it('logout-all: limite por usuário', async () => {
    await register('c@t.com')
    let last = 0
    // Executa: loga e faz logout-all além do máximo
    for (let i = 0; i <= limits.logoutAllUser.max; i++) {
      const a = agent()
      await a.post('/api/auth/login').send({ email: 'c@t.com', password: 'chuva-forte-sobre-a-serra' })
      last = (await a.post('/api/auth/logout-all')).status
    }
    // Verifica: a última foi bloqueada
    expect(last).toBe(429)
  })

  // Garante o limite nas rotas de admin por usuário logado
  it('rotas admin (/api/users): limite por usuário autenticado', async () => {
    // Prepara: usuário comum logado
    await register('d@t.com')
    const a = agent()
    await a.post('/api/auth/login').send({ email: 'd@t.com', password: 'chuva-forte-sobre-a-serra' })
    // Executa: chama /api/users além do máximo
    let last = 0
    for (let i = 0; i <= limits.admin.max; i++) last = (await a.get('/api/users')).status
    expect(last).toBe(429) // antes do limite seria 403 (não é admin)
  })
})
