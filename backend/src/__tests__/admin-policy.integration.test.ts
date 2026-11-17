import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'

describe.skipIf(!url)('Política de contas administrativas (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let ids: { admin: string; admin2: string; emergency: string; member: string }

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  const loginAs = async (email: string) => {
    const a = supertest.agent(app.server)
    expect((await a.post('/api/auth/login').send({ email, password: PASS })).status).toBe(200)
    return a
  }

  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    const mk = (name: string, role: 'ADMIN' | 'MEMBER', isEmergency = false) =>
      prisma.user.create({ data: { name, email: `${name}@t.com`, role, password, isEmergency } })
    const [admin, admin2, emergency, member] = await Promise.all([
      mk('adm', 'ADMIN'), mk('adm2', 'ADMIN'), mk('emg', 'ADMIN', true), mk('mem', 'MEMBER'),
    ])
    ids = { admin: admin.id, admin2: admin2.id, emergency: emergency.id, member: member.id }
  })

  it('cadastro público nunca cria ADMIN', async () => {
    const r = await supertest(app.server)
      .post('/api/auth/register')
      .send({ name: 'Novo', email: 'novo@t.com', password: 'Uma-senha-bem-longa-9!', role: 'ADMIN' })
    expect(r.status).toBe(201)
    expect(r.body.role).toBe('MEMBER')
  })

  it('promover a ADMIN exige a senha de quem promove', async () => {
    const a = await loginAs('adm@t.com')
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN' })).status).toBe(403)
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN', currentPassword: 'errada-123' })).status).toBe(403)
    expect((await a.patch(`/api/users/${ids.member}/role`).send({ role: 'ADMIN', currentPassword: PASS })).status).toBe(200)
  })

  it('proíbe autoelevação/autoalteração e autodesativação', async () => {
    const a = await loginAs('adm@t.com')
    expect((await a.patch(`/api/users/${ids.admin}/role`).send({ role: 'MEMBER' })).status).toBe(400)
    expect((await a.post(`/api/users/${ids.admin}/disable`)).status).toBe(400)
  })

  it('conta de emergência é intocável pela API', async () => {
    const a = await loginAs('adm@t.com')
    expect((await a.patch(`/api/users/${ids.emergency}/role`).send({ role: 'MEMBER' })).status).toBe(403)
    expect((await a.post(`/api/users/${ids.emergency}/disable`)).status).toBe(403)
    expect((await a.delete(`/api/users/${ids.emergency}`)).status).toBe(403)
  })

  it('desativar derruba sessões, bloqueia login e preserva o registro', async () => {
    const m = await loginAs('mem@t.com')
    const a = await loginAs('adm@t.com')
    expect((await a.post(`/api/users/${ids.member}/disable`)).status).toBe(204)
    expect((await m.get('/api/auth/me')).status).toBe(401)
    expect((await supertest(app.server).post('/api/auth/login').send({ email: 'mem@t.com', password: PASS })).status).toBe(401)
    expect(await prisma.user.findUnique({ where: { id: ids.member } })).toMatchObject({ disabledAt: expect.any(Date) })
    expect((await a.post(`/api/users/${ids.member}/enable`)).status).toBe(204)
    await loginAs('mem@t.com')
    const logs = await prisma.auditLog.findMany({ where: { action: { in: ['USER_DISABLE', 'USER_ENABLE'] } } })
    expect(logs.map((l) => l.action).sort()).toEqual(['USER_DISABLE', 'USER_ENABLE'])
  })
})
