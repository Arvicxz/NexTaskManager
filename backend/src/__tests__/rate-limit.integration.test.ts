import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { limits } from '../security/rate-limit.js'

const url = process.env.TEST_DATABASE_URL

describe.skipIf(!url)('Rate limiting (integração)', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
  })
  afterAll(async () => {
    await app.close()
  })

  const agent = () => supertest.agent(app.server)
  const register = (email: string, a = agent()) =>
    a.post('/api/auth/register').send({ name: 'U', email, password: 'chuva-forte-sobre-a-serra' })

  it('login: após 5 falhas no mesmo email bloqueia com 429, mesmo com senha correta', async () => {
    await register('a@t.com')
    for (let i = 0; i < limits.loginEmail.max; i++) {
      const r = await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'errada' })
      expect(r.status).toBe(401)
    }
    // A (max+1)-ésima falha dispara o bloqueio; a seguinte já é 429
    await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'errada' })
    const blocked = await agent().post('/api/auth/login').send({ email: 'a@t.com', password: 'chuva-forte-sobre-a-serra' })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('login: sucesso zera o contador de falhas do email', async () => {
    await register('b@t.com')
    for (let i = 0; i < limits.loginEmail.max - 1; i++) {
      await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'errada' })
    }
    const ok = await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'chuva-forte-sobre-a-serra' })
    expect(ok.status).toBe(200)
    for (let i = 0; i < limits.loginEmail.max - 1; i++) {
      const r = await agent().post('/api/auth/login').send({ email: 'b@t.com', password: 'errada' })
      expect(r.status).toBe(401)
    }
  })

  it('login: email inexistente também é limitado (sem revelar existência)', async () => {
    for (let i = 0; i <= limits.loginEmail.max; i++) {
      await agent().post('/api/auth/login').send({ email: 'ninguem@t.com', password: 'x' })
    }
    const r = await agent().post('/api/auth/login').send({ email: 'ninguem@t.com', password: 'x' })
    expect(r.status).toBe(429)
  })

  it('login: limite por IP bloqueia mesmo variando o email', async () => {
    let last = 0
    for (let i = 0; i <= limits.loginIp.max; i++) {
      last = (await agent().post('/api/auth/login').send({ email: `u${i}@t.com`, password: 'x' })).status
    }
    expect(last).toBe(429)
  })

  it('cadastro: limite por IP (429 após o máximo)', async () => {
    for (let i = 0; i < limits.registerIp.max; i++) {
      expect((await register(`r${i}@t.com`)).status).toBe(201)
    }
    expect((await register('extra@t.com')).status).toBe(429)
  })

  it('logout: limite por IP', async () => {
    let last = 0
    for (let i = 0; i <= limits.logoutIp.max; i++) {
      last = (await agent().post('/api/auth/logout')).status
    }
    expect(last).toBe(429)
  })

  it('logout-all: limite por usuário', async () => {
    await register('c@t.com')
    let last = 0
    for (let i = 0; i <= limits.logoutAllUser.max; i++) {
      const a = agent()
      await a.post('/api/auth/login').send({ email: 'c@t.com', password: 'chuva-forte-sobre-a-serra' })
      last = (await a.post('/api/auth/logout-all')).status
    }
    expect(last).toBe(429)
  })

  it('rotas admin (/api/users): limite por usuário autenticado', async () => {
    await register('d@t.com')
    const a = agent()
    await a.post('/api/auth/login').send({ email: 'd@t.com', password: 'chuva-forte-sobre-a-serra' })
    let last = 0
    for (let i = 0; i <= limits.admin.max; i++) last = (await a.get('/api/users')).status
    expect(last).toBe(429) // antes do limite seria 403 (não é admin)
  })
})
