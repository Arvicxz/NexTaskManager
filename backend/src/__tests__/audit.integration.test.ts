import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { sanitizeMetadata } from '../audit/audit.js'

// URL do banco de teste e senha padrão dos usuários criados
const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'

// Testa a limpeza de dados sensíveis no metadata da auditoria
describe('sanitizeMetadata', () => {
  // Garante que senha, token e cookie somem até em objetos aninhados e listas
  it('remove chaves sensíveis em qualquer nível', () => {
    expect(
      sanitizeMetadata({ ok: 1, password: 'x', nested: { token: 't', resetToken: 'r', keep: true }, list: [{ cookie: 'c', a: 1 }] }),
    ).toEqual({ ok: 1, nested: { keep: true }, list: [{ a: 1 }] })
  })
})

// Testa os registros de auditoria gerados pelas ações (só roda com banco)
describe.skipIf(!url)('Auditoria de segurança (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  // IDs dos usuários criados em cada teste
  let ids: { admin: string; manager: string; member: string; other: string }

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

  // Helper: loga (opcionalmente com x-request-id) e devolve o agent
  const loginAs = async (email: string, rid?: string) => {
    const a = supertest.agent(app.server)
    const r = await a.post('/api/auth/login').set(rid ? { 'x-request-id': rid } : {}).send({ email, password: PASS })
    expect(r.status).toBe(200)
    return a
  }
  // Helper: busca os logs de uma ação, do mais antigo ao mais novo
  const logs = (action: string) => prisma.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } })

  // Prepara: cria admin, gerente e dois membros
  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    // Helper: cria usuário com email <nome>@t.com
    const mk = (name: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') =>
      prisma.user.create({ data: { name, email: `${name}@t.com`, role, password } })
    const [admin, manager, member, other] = await Promise.all([mk('adm', 'ADMIN'), mk('mgr', 'MANAGER'), mk('mem', 'MEMBER'), mk('oth', 'MEMBER')])
    ids = { admin: admin.id, manager: manager.id, member: member.id, other: other.id }
  })

  // Garante que login ok/falho é auditado sem guardar senha nem email
  it('login com sucesso e falho, sem senha, com correlação e hash do email', async () => {
    // Executa: um login certo (com request id) e um errado
    await loginAs('mem@t.com', 'corr-id-12345')
    const bad = await supertest(app.server).post('/api/auth/login').send({ email: 'mem@t.com', password: 'errada-123' })
    expect(bad.status).toBe(401)
    expect(bad.headers['x-request-id']).toBeTruthy()

    // Verifica: um log SUCCESS e um FAILURE com os request ids certos
    const [ok, fail] = await logs('LOGIN')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', actorUserId: ids.member, requestId: 'corr-id-12345' })
    expect(fail).toMatchObject({ outcome: 'FAILURE', actorUserId: null, requestId: bad.headers['x-request-id'] })
    // Verifica: o email do login falho vira um hash curto
    expect(fail.identityHash).toMatch(/^[0-9a-f]{16}$/)

    // Verifica: nenhuma senha ou email em texto puro nos logs
    const dump = JSON.stringify(await prisma.auditLog.findMany())
    expect(dump).not.toContain(PASS)
    expect(dump).not.toContain('errada-123')
    expect(dump).not.toContain('mem@t.com')
  })

  // Garante que um request id com caracteres perigosos é trocado por um UUID
  it('x-request-id inseguro é descartado', async () => {
    const r = await supertest(app.server).get('/health').set('x-request-id', 'a b;c<x>')
    expect(r.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })

  // Garante que logout e logout-all geram seus logs
  it('logout e logout-all (com encerramento de sessões)', async () => {
    // Executa: logout simples
    const a = await loginAs('mem@t.com')
    await a.post('/api/auth/logout')
    expect(await logs('LOGOUT')).toHaveLength(1)

    // Executa: logout de todas as sessões
    const b = await loginAs('mem@t.com')
    await b.post('/api/auth/logout-all')
    // Verifica: LOGOUT_ALL e SESSIONS_REVOKED do membro
    expect(await logs('LOGOUT_ALL')).toHaveLength(1)
    expect((await logs('SESSIONS_REVOKED'))[0]).toMatchObject({ targetUserId: ids.member })
  })

  // Garante que troca de role é auditada, inclusive a negada
  it('role: alteração por ADMIN auditada; negada para MEMBER', async () => {
    // Executa: admin promove outro membro a MANAGER
    const admin = await loginAs('adm@t.com')
    expect((await admin.patch(`/api/users/${ids.other}/role`).send({ role: 'MANAGER' })).status).toBe(200)
    // Verifica: log com de/para e sessões do alvo revogadas
    const [ok] = await logs('ROLE_CHANGE')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', actorUserId: ids.admin, targetUserId: ids.other, metadata: { from: 'MEMBER', to: 'MANAGER' } })
    expect(await logs('SESSIONS_REVOKED')).toHaveLength(1)

    // Executa: membro tenta mudar role e recebe 403
    const member = await loginAs('mem@t.com')
    expect((await member.patch(`/api/users/${ids.other}/role`).send({ role: 'ADMIN' })).status).toBe(403)
    // Verifica: tentativa registrada como DENIED
    expect((await logs('ROLE_CHANGE'))[1]).toMatchObject({ outcome: 'DENIED', actorUserId: ids.member })
  })

  // Garante que exclusão é auditada e o log fica mesmo sem o usuário
  it('exclusão de usuário: sucesso e negado; registro sobrevive ao usuário', async () => {
    // Executa: membro tenta excluir (403), admin exclui (204)
    const member = await loginAs('mem@t.com')
    expect((await member.delete(`/api/users/${ids.other}`)).status).toBe(403)
    const admin = await loginAs('adm@t.com')
    expect((await admin.delete(`/api/users/${ids.other}`)).status).toBe(204)
    // Verifica: um log DENIED e um SUCCESS
    const [denied, ok] = await logs('USER_DELETE')
    expect(denied.outcome).toBe('DENIED')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', targetUserId: ids.other })
  })

  // Garante a auditoria de criar, editar, trocar membros e excluir projeto
  it('projetos: criar, editar com membros, negar e excluir', async () => {
    // Executa: gerente cria projeto com um membro
    const mgr = await loginAs('mgr@t.com')
    const created = await mgr.post('/api/projects').send({ name: 'P1', memberIds: [ids.member] })
    expect(created.status).toBe(201)
    const pid = created.body.id as string
    expect((await logs('PROJECT_CREATE'))[0]).toMatchObject({ outcome: 'SUCCESS', projectId: pid, actorUserId: ids.manager })

    // Executa: edita o projeto trocando o membro
    expect((await mgr.put(`/api/projects/${pid}`).send({ name: 'P1b', memberIds: [ids.other] })).status).toBe(200)
    expect((await logs('PROJECT_UPDATE'))[0]).toMatchObject({ outcome: 'SUCCESS', projectId: pid })
    // Verifica: log lista quem entrou e quem saiu
    expect((await logs('PROJECT_MEMBERS_CHANGE'))[0].metadata).toEqual({ added: [ids.other], removed: [ids.member] })

    // Executa: membro tenta excluir (403); gerente exclui (204)
    const outsider = await loginAs('oth@t.com')
    expect((await outsider.delete(`/api/projects/${pid}`)).status).toBe(403)
    expect((await mgr.delete(`/api/projects/${pid}`)).status).toBe(204)
    // Verifica: um DENIED seguido de um SUCCESS
    const del = await logs('PROJECT_DELETE')
    expect(del.map((d) => d.outcome)).toEqual(['DENIED', 'SUCCESS'])
  })

  // Garante que erro ao gravar o log não quebra o login
  it('falha ao gravar auditoria não derruba a operação', async () => {
    // Prepara: troca o create da auditoria por um que sempre falha
    const spy = app.prisma.auditLog.create
    ;(app.prisma.auditLog as any).create = () => Promise.reject(new Error('db down'))
    try {
      // Executa e verifica: login ainda dá 200
      await loginAs('mem@t.com')
    } finally {
      // Restaura o create original
      ;(app.prisma.auditLog as any).create = spy
    }
  })
})
