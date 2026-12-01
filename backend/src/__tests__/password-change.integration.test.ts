import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

// URL do banco de teste e senhas usadas: antiga, nova e "vazada"
const url = process.env.TEST_DATABASE_URL
const OLD = 'chuva-forte-sobre-a-serra'
const NEW = 'lua-cheia-no-sertao-2026'
const LEAKED = 'senha-vazada-conhecida-99'

// Testa a política de senha no cadastro, na troca e no reset (só com banco)
describe.skipIf(!url)('Política de senha e troca de senha (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // ID da usuária criada antes de cada teste
  let userId: string

  // Sobe o app e conecta o Prisma uma vez para o arquivo
  beforeAll(async () => {
    // Verificador injetado: simula o HIBP sem rede
    app = await buildApp({ logger: false, breachChecker: async (pw) => pw === LEAKED })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  // Fecha banco e app no fim
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  // Prepara: cria a usuária Maria com a senha antiga
  beforeEach(async () => {
    const u = await prisma.user.create({
      data: { name: 'Maria Souza', email: 'maria@t.com', password: await bcrypt.hash(OLD, 4) },
    })
    userId = u.id
  })

  // Helper: novo cliente HTTP com cookies próprios
  const agent = () => supertest.agent(app.server)
  // Helper: loga como Maria (senha antiga por padrão) e exige 200
  const loginAs = async (password = OLD) => {
    const a = agent()
    expect((await a.post('/api/auth/login').send({ email: 'maria@t.com', password })).status).toBe(200)
    return a
  }
  // Helper: tenta cadastrar novo@t.com com a senha dada
  const register = (password: string, extra = {}) =>
    agent().post('/api/auth/register').send({ name: 'Novo', email: 'novo@t.com', password, ...extra })

  // Regras de senha no cadastro
  describe('cadastro', () => {
    // Garante que uma frase longa e simples é aceita
    it('aceita frase longa, sem exigir maiúscula/número/símbolo', async () => {
      expect((await register('minhacasatemtrescachorros')).status).toBe(201)
    })
    // Senhas ruins no formato [motivo, senha]
    // Garante 400 e que o usuário não é criado
    it.each([
      ['curta', 'abc1234'],
      ['comum', 'password1234'],
      ['previsível', '111111111111'],
      ['maior que 72 bytes', 'x1y2'.repeat(19)],
      ['derivada do email', 'novo-novo-novo-2026'],
    ])('rejeita senha %s com 400', async (_n, pw) => {
      expect((await register(pw)).status).toBe(400)
      expect(await prisma.user.count({ where: { email: 'novo@t.com' } })).toBe(0)
    })
    // Garante que senha em vazamentos é recusada com mensagem clara
    it('rejeita senha vazada', async () => {
      const r = await register(LEAKED)
      expect(r.status).toBe(400)
      expect(r.body.message).toMatch(/vazamentos/)
    })
  })

  // Senhas antigas não são revalidadas no login
  describe('login com senha antiga fraca', () => {
    // Garante que quem já tem senha fraca ainda consegue entrar
    it('usuário existente com senha que não passaria na política ainda consegue entrar', async () => {
      // Prepara: troca a senha no banco por uma fraca
      await prisma.user.update({ where: { id: userId }, data: { password: await bcrypt.hash('abc1234', 4) } })
      // Executa e verifica: login dá 200
      await loginAs('abc1234')
    })
  })

  // Troca de senha pelo próprio usuário
  describe('troca de senha', () => {
    // Garante que sem login a troca é negada
    it('exige autenticação', async () => {
      const r = await agent().post('/api/auth/change-password').send({ currentPassword: OLD, newPassword: NEW })
      expect(r.status).toBe(401)
    })

    // Garante o efeito completo da troca nas sessões e na auditoria
    it('troca: nova senha vale, antiga não; esta sessão continua; outras caem; cookie antigo é inválido', async () => {
      // Prepara: duas sessões abertas
      const here = await loginAs()
      const other = await loginAs()
      // Executa: troca a senha pela sessão "here"
      const r = await here.post('/api/auth/change-password').send({ currentPassword: OLD, newPassword: NEW })
      expect(r.status).toBe(200)

      // Verifica: sessões e senhas depois da troca
      expect((await here.get('/api/auth/me')).status).toBe(200) // continua logado
      expect((await other.get('/api/auth/me')).status).toBe(401) // demais dispositivos caem
      expect((await agent().post('/api/auth/login').send({ email: 'maria@t.com', password: OLD })).status).toBe(401)
      await loginAs(NEW)

      // Verifica: auditoria registrou a troca, sem guardar a senha nova
      const actions = (await prisma.auditLog.findMany({ where: { actorUserId: userId } })).map((l) => l.action)
      expect(actions).toContain('PASSWORD_CHANGE')
      expect(actions).toContain('SESSIONS_REVOKED')
      expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(NEW)
    })

    // Garante que senha atual errada não troca nada e gera log de falha
    it('senha atual errada → 400, nada muda, falha auditada', async () => {
      // Executa: tenta trocar com a senha atual errada
      const a = await loginAs()
      const r = await a.post('/api/auth/change-password').send({ currentPassword: 'errada-errada-1', newPassword: NEW })
      expect(r.status).toBe(400)
      // Verifica: senha antiga ainda funciona
      await loginAs(OLD)
      // Verifica: log de falha da troca
      const [log] = await prisma.auditLog.findMany({ where: { action: 'PASSWORD_CHANGE' } })
      expect(log).toMatchObject({ outcome: 'FAILURE', actorUserId: userId })
    })

    // Novas senhas inválidas no formato [motivo, senha]
    // Garante 400 e que a senha antiga continua valendo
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

    // Garante que o reset por token aplica a mesma política
    it('reset por token também recusa senha fraca ou vazada', async () => {
      const token = 'x'.repeat(40)
      // Executa: tenta reset com senha comum e com senha vazada
      for (const password of ['password1234', LEAKED]) {
        expect((await agent().post('/api/auth/reset-password').send({ token, password })).status).toBe(400)
      }
    })
  })
})
