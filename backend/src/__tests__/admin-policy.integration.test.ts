import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// URL do banco de teste e senha padrão dos usuários criados
const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'

// Testa as regras de proteção das contas ADMIN (só roda com banco)
describe.skipIf(!url)('Política de contas administrativas (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // IDs dos usuários criados antes de cada teste
  let ids: { admin: string; admin2: string; emergency: string; member: string }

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

  // Helper: loga com o email dado e devolve o agent com o cookie
  const loginAs = async (email: string) => {
    const a = supertest.agent(app.server)
    expect((await a.post('/api/auth/login').send({ email, password: PASS })).status).toBe(200)
    return a
  }

  // Prepara: cria 2 admins, 1 conta de emergência e 1 membro
  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    // Helper: cria usuário com email <nome>@t.com
    const mk = (name: string, role: 'ADMIN' | 'MEMBER', isEmergency = false) =>
      prisma.user.create({ data: { name, email: `${name}@t.com`, role, password, isEmergency } })
    const [admin, admin2, emergency, member] = await Promise.all([
      mk('adm', 'ADMIN'), mk('adm2', 'ADMIN'), mk('emg', 'ADMIN', true), mk('mem', 'MEMBER'),
    ])
    ids = { admin: admin.id, admin2: admin2.id, emergency: emergency.id, member: member.id }
  })

  // Garante que pedir role ADMIN no cadastro é ignorado
  it('cadastro público nunca cria ADMIN', async () => {
    // Executa: cadastro pedindo role ADMIN
    const r = await supertest(app.server)
      .post('/api/auth/register')
      .send({ name: 'Novo', email: 'novo@t.com', password: 'Uma-senha-bem-longa-9!', role: 'ADMIN' })
    // Verifica: criado, mas como MEMBER
    expect(r.status).toBe(201)
    expect(r.body.role).toBe('MEMBER')
  })

  // Garante que promover a ADMIN pede a senha correta do admin
  it('promover a ADMIN exige a senha de quem promove', async () => {
    const a = await loginAs('adm@t.com')
    // Sem senha: 403
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN' })).status).toBe(403)
    // Senha errada: 403
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN', currentPassword: 'errada-123' })).status).toBe(403)
    // Senha certa: 200
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN', currentPassword: PASS })).status).toBe(200)
  })

  // Garante que o admin não muda o próprio role nem se desativa
  it('proíbe autoelevação/autoalteração e autodesativação', async () => {
    const a = await loginAs('adm@t.com')
    expect((await a.patch(`/api/users/${ids.admin}/role`).send({ role: 'MEMBER' })).status).toBe(400)
    expect((await a.post(`/api/users/${ids.admin}/disable`)).status).toBe(400)
  })

  // Garante que a conta de emergência não pode ser alterada/desativada/apagada
  it('conta de emergência é intocável pela API', async () => {
    const a = await loginAs('adm@t.com')
    expect((await a.patch(`/api/users/${ids.emergency}/role`).send({ role: 'MEMBER' })).status).toBe(403)
    expect((await a.post(`/api/users/${ids.emergency}/disable`)).status).toBe(403)
    expect((await a.delete(`/api/users/${ids.emergency}`)).status).toBe(403)
  })

  // Garante o ciclo desativar/reativar e o registro na auditoria
  it('desativar derruba sessões, bloqueia login e preserva o registro', async () => {
    // Prepara: membro e admin logados
    const m = await loginAs('mem@t.com')
    const a = await loginAs('adm@t.com')
    // Executa: admin desativa o membro
    expect((await a.post(`/api/users/${ids.member}/disable`)).status).toBe(204)
    // Verifica: sessão do membro caiu e novo login é negado
    expect((await m.get('/api/auth/me')).status).toBe(401)
    expect((await supertest(app.server).post('/api/auth/login').send({ email: 'mem@t.com', password: PASS })).status).toBe(401)
    // Verifica: usuário continua no banco, com data de desativação
    expect(await prisma.user.findUnique({ where: { id: ids.member } })).toMatchObject({ disabledAt: expect.any(Date) })
    // Executa: reativa e confirma que o login volta a funcionar
    expect((await a.post(`/api/users/${ids.member}/enable`)).status).toBe(204)
    await loginAs('mem@t.com')
    // Verifica: auditoria registrou desativação e reativação
    const logs = await prisma.auditLog.findMany({ where: { action: { in: ['USER_DISABLE', 'USER_ENABLE'] } } })
    expect(logs.map((l) => l.action).sort()).toEqual(['USER_DISABLE', 'USER_ENABLE'])
  })
})
