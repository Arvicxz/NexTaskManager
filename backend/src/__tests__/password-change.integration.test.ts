import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

const url = process.env.TEST_DATABASE_URL
const OLD = 'chuva-forte-sobre-a-serra'
const NEW = 'lua-cheia-no-sertao-2026'
const LEAKED = 'senha-vazada-conhecida-99'

describe.skipIf(!url)('Política de senha e troca de senha (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let userId: string

  beforeAll(async () => {
    // Verificador injetado: simula o HIBP sem rede
    app = await buildApp({ logger: false, breachChecker: async (pw) => pw === LEAKED })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  beforeEach(async () => {
    const u = await prisma.user.create({
      data: { name: 'Maria Souza', email: 'maria@t.com', password: await bcrypt.hash(OLD, 4) },
    })
    userId = u.id
  })

  const agent = () => supertest.agent(app.server)
  const loginAs = async (password = OLD) => {
    const a = agent()
    expect((await a.post('/api/auth/login').send({ email: 'maria@t.com', password })).status).toBe(200)
    return a
  }
  const register = (password: string, extra = {}) =>
    agent().post('/api/auth/register').send({ name: 'Novo', email: 'novo@t.com', password, ...extra })

  describe('cadastro', () => {
    it('aceita frase longa, sem exigir maiúscula/número/símbolo', async () => {
      expect((await register('minhacasatemtrescachorros')).status).toBe(201)
    })
    it.each([
      ['curta', 'abc12345'],
      ['comum', 'password1234'],
      ['previsível', '111111111111'],
      ['maior que 72 bytes', 'x1y2'.repeat(19)],
      ['derivada do email', 'novo-novo-novo-2026'],
    ])('rejeita senha %s com 400', async (_n, pw) => {
      expect((await register(pw)).status).toBe(400)
      expect(await prisma.user.count({ where: { email: 'novo@t.com' } })).toBe(0)
    })
    it('rejeita senha vazada', async () => {
      const r = await register(LEAKED)
      expect(r.status).toBe(400)
      expect(r.body.message).toMatch(/vazamentos/)
    })
  })

  describe('login com senha antiga fraca', () => {
    it('usuário existente com senha que não passaria na política ainda consegue entrar', async () => {
      await prisma.user.update({ where: { id: userId }, data: { password: await bcrypt.hash('abc12345', 4) } })
      await loginAs('abc12345')
    })
  })

  describe('troca de senha', () => {
    it('exige autenticação', async () => {
      const r = await agent().post('/api/auth/change-password').send({ currentPassword: OLD, newPassword: NEW })
      expect(r.status).toBe(401)
    })

    it('troca: nova senha vale, antiga não; esta sessão continua; outras caem; cookie antigo é inválido', async () => {
      const here = await loginAs()
      const other = await loginAs()
      const r = await here.post('/api/auth/change-password').send({ currentPassword: OLD, newPassword: NEW })
      expect(r.status).toBe(200)

      expect((await here.get('/api/auth/me')).status).toBe(200) // continua logado
      expect((await other.get('/api/auth/me')).status).toBe(401) // demais dispositivos caem
      expect((await agent().post('/api/auth/login').send({ email: 'maria@t.com', password: OLD })).status).toBe(401)
      await loginAs(NEW)

      const actions = (await prisma.auditLog.findMany({ where: { actorUserId: userId } })).map((l) => l.action)
      expect(actions).toContain('PASSWORD_CHANGE')
      expect(actions).toContain('SESSIONS_REVOKED')
      expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(NEW)
    })

    it('senha atual errada → 400, nada muda, falha auditada', async () => {
      const a = await loginAs()
      const r = await a.post('/api/auth/change-password').send({ currentPassword: 'errada-errada-1', newPassword: NEW })
      expect(r.status).toBe(400)
      await loginAs(OLD)
      const [log] = await prisma.auditLog.findMany({ where: { action: 'PASSWORD_CHANGE' } })
      expect(log).toMatchObject({ outcome: 'FAILURE', actorUserId: userId })
    })

    it.each([
      ['igual à atual', OLD],
      ['curta', 'curta'],
      ['comum', 'password1234'],
      ['contém o nome', 'maria-souza-2026!!'],
      ['vazada', LEAKED],
    ])('nova senha %s → 400 e a senha permanece', async (_n, newPassword) => {
      const a = await loginAs()
      expect((await a.post('/api/auth/change-password').send({ currentPassword: OLD, newPassword })).status).toBe(400)
      await loginAs(OLD)
    })

    it('reset por token também recusa senha fraca ou vazada', async () => {
      const token = 'x'.repeat(40)
      for (const password of ['password1234', LEAKED]) {
        expect((await agent().post('/api/auth/reset-password').send({ token, password })).status).toBe(400)
      }
    })
  })
})
