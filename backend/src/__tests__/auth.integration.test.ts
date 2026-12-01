import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// Dados do usuário usado em todos os testes
const user = { name: 'Test User', email: 'test@example.com', password: 'chuva-forte-sobre-a-serra' }

// Testa cadastro, login, logout e acesso a rota protegida
describe('Auth (integração)', () => {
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

  // Cada teste usa seu próprio agent (cookies isolados) e cria seus dados,
  // pois o setup limpa o banco após cada teste.
  // Helper: novo cliente HTTP com cookies próprios
  const newAgent = () => supertest.agent(app.server)
  // Helper: cadastra o usuário padrão
  const registerUser = (agent = newAgent()) => agent.post('/api/auth/register').send(user)
  // Helper: faz login (senha padrão ou a informada)
  const login = (agent: ReturnType<typeof newAgent>, password = user.password) =>
    agent.post('/api/auth/login').send({ email: user.email, password })

  // Garante que o cadastro cria MEMBER e não devolve a senha
  it('register: 201 com { id, name, email, role } e sem senha', async () => {
    const res = await registerUser()
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: user.name, email: user.email, role: 'MEMBER' })
    expect(res.body).toHaveProperty('id')
    expect(res.body).not.toHaveProperty('password')
  })

  // Garante que o mesmo email não cadastra duas vezes
  it('register: 409 com email duplicado', async () => {
    // Prepara: cadastra uma vez
    await registerUser()
    // Executa: cadastra de novo
    const res = await registerUser()
    // Verifica: conflito
    expect(res.status).toBe(409)
  })

  // Garante que login certo devolve cookie de sessão
  it('login: 200 e define cookie de sessão', async () => {
    await registerUser()
    const res = await login(newAgent())
    expect(res.status).toBe(200)
    expect(res.headers['set-cookie']).toBeDefined()
  })

  // Garante que senha errada é recusada
  it('login: 401 com senha incorreta', async () => {
    await registerUser()
    const res = await login(newAgent(), 'wrongpassword')
    expect(res.status).toBe(401)
  })

  // Garante que após logout a sessão não vale mais
  it('logout: 200 e destrói a sessão', async () => {
    // Prepara: cadastra e loga
    await registerUser()
    const agent = newAgent()
    await login(agent)
    // Executa: logout
    const res = await agent.post('/api/auth/logout')
    // Verifica: logout ok e /me passa a dar 401
    expect(res.status).toBe(200)
    expect((await agent.get('/api/auth/me')).status).toBe(401)
  })

  // Garante que rota protegida exige login
  it('rota protegida sem sessão: 401', async () => {
    const res = await newAgent().get('/api/projects')
    expect(res.status).toBe(401)
  })

  // Garante que com login a rota protegida responde
  it('rota protegida com sessão válida: 200', async () => {
    await registerUser()
    const agent = newAgent()
    await login(agent)
    const res = await agent.get('/api/projects')
    expect(res.status).toBe(200)
  })
})
