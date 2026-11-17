import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

const user = { name: 'Test User', email: 'test@example.com', password: 'chuva-forte-sobre-a-serra' }

describe('Auth (integração)', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  // Cada teste usa seu próprio agent (cookies isolados) e cria seus dados,
  // pois o setup limpa o banco após cada teste.
  const newAgent = () => supertest.agent(app.server)
  const registerUser = (agent = newAgent()) => agent.post('/api/auth/register').send(user)
  const login = (agent: ReturnType<typeof newAgent>, password = user.password) =>
    agent.post('/api/auth/login').send({ email: user.email, password })

  it('register: 201 com { id, name, email, role } e sem senha', async () => {
    const res = await registerUser()
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: user.name, email: user.email, role: 'MEMBER' })
    expect(res.body).toHaveProperty('id')
    expect(res.body).not.toHaveProperty('password')
  })

  it('register: 409 com email duplicado', async () => {
    await registerUser()
    const res = await registerUser()
    expect(res.status).toBe(409)
  })

  it('login: 200 e define cookie de sessão', async () => {
    await registerUser()
    const res = await login(newAgent())
    expect(res.status).toBe(200)
    expect(res.headers['set-cookie']).toBeDefined()
  })

  it('login: 401 com senha incorreta', async () => {
    await registerUser()
    const res = await login(newAgent(), 'wrongpassword')
    expect(res.status).toBe(401)
  })

  it('logout: 200 e destrói a sessão', async () => {
    await registerUser()
    const agent = newAgent()
    await login(agent)
    const res = await agent.post('/api/auth/logout')
    expect(res.status).toBe(200)
    expect((await agent.get('/api/auth/me')).status).toBe(401)
  })

  it('rota protegida sem sessão: 401', async () => {
    const res = await newAgent().get('/api/projects')
    expect(res.status).toBe(401)
  })

  it('rota protegida com sessão válida: 200', async () => {
    await registerUser()
    const agent = newAgent()
    await login(agent)
    const res = await agent.get('/api/projects')
    expect(res.status).toBe(200)
  })
})
