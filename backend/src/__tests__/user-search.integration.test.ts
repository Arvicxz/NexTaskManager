import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// URL do banco de teste e senha padrão dos usuários
const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'

// Testa a busca de usuários usada para escolher membros de projeto
describe.skipIf(!url)('Busca de usuários para gestores (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient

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

  // Helper: loga com o email dado e devolve o agent
  const loginAs = async (email: string) => {
    const a = supertest.agent(app.server)
    expect((await a.post('/api/auth/login').send({ email, password: PASS })).status).toBe(200)
    return a
  }

  // Prepara: usuários de todos os tipos, incluindo desativado e emergência
  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    // Helper: cria usuário com dados extras opcionais
    const mk = (
      name: string,
      email: string,
      role: 'ADMIN' | 'MANAGER' | 'MEMBER',
      extra: { isEmergency?: boolean; disabledAt?: Date } = {}
    ) => prisma.user.create({ data: { name, email, role, password, ...extra } })
    await Promise.all([
      mk('Ana Admin', 'ana@t.com', 'ADMIN'),
      mk('Gabi Gerente', 'gabi@t.com', 'MANAGER'),
      mk('Marcos Membro', 'marcos@t.com', 'MEMBER'),
      mk('Bruna Souza', 'bruna.qa@t.com', 'MEMBER'),
      mk('Davi Desativado', 'davi@t.com', 'MEMBER', { disabledAt: new Date() }),
      mk('Emergência', 'emergencia@t.com', 'ADMIN', { isEmergency: true }),
    ])
  })

  // Garante que só gestores (MANAGER/ADMIN) usam a busca
  it('libera para MANAGER e ADMIN e nega para MEMBER', async () => {
    expect((await (await loginAs('gabi@t.com')).get('/api/users/search')).status).toBe(200)
    expect((await (await loginAs('ana@t.com')).get('/api/users/search')).status).toBe(200)
    expect((await (await loginAs('marcos@t.com')).get('/api/users/search')).status).toBe(403)
  })

  // Garante que sem login a busca dá 401
  it('exige sessão', async () => {
    expect((await supertest(app.server).get('/api/users/search')).status).toBe(401)
  })

  // Garante a lista limpa: campos mínimos, ordem por nome e sem contas ocultas
  it('devolve só id, nome e email, ordenados, sem desativados nem emergência', async () => {
    const r = await (await loginAs('gabi@t.com')).get('/api/users/search')
    expect(r.status).toBe(200)
    // Verifica: nomes em ordem alfabética, sem Davi e sem Emergência
    expect(r.body.map((u: { name: string }) => u.name)).toEqual([
      'Ana Admin',
      'Bruna Souza',
      'Gabi Gerente',
      'Marcos Membro',
    ])
    // Verifica: cada item tem só email, id e name
    for (const u of r.body) expect(Object.keys(u).sort()).toEqual(['email', 'id', 'name'])
  })

  // Garante a busca por nome ou email, ignorando maiúsculas
  it('filtra por nome ou email sem diferenciar maiúsculas', async () => {
    const a = await loginAs('gabi@t.com')
    // Busca pelo nome em maiúsculas
    const byName = await a.get('/api/users/search').query({ q: 'MARCOS' })
    expect(byName.body.map((u: { email: string }) => u.email)).toEqual(['marcos@t.com'])
    // Busca por parte do email
    const byEmail = await a.get('/api/users/search').query({ q: 'bruna.qa' })
    expect(byEmail.body.map((u: { name: string }) => u.name)).toEqual(['Bruna Souza'])
    // Usuário desativado não aparece
    const disabled = await a.get('/api/users/search').query({ q: 'davi' })
    expect(disabled.body).toEqual([])
  })

  // Garante o limite de resultados e a validação de take e q
  it('respeita take e valida os parâmetros', async () => {
    const a = await loginAs('gabi@t.com')
    expect((await a.get('/api/users/search').query({ take: 2 })).body).toHaveLength(2)
    expect((await a.get('/api/users/search').query({ take: 51 })).status).toBe(400)
    expect((await a.get('/api/users/search').query({ take: 0 })).status).toBe(400)
    expect((await a.get('/api/users/search').query({ q: 'x'.repeat(101) })).status).toBe(400)
  })

  // Garante que a listagem completa de usuários segue só para ADMIN
  it('não altera o acesso a GET /api/users, que continua só de ADMIN', async () => {
    expect((await (await loginAs('gabi@t.com')).get('/api/users')).status).toBe(403)
  })
})
