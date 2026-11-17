import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { sanitizeMetadata } from '../audit/audit.js'

const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'

describe('sanitizeMetadata', () => {
  it('remove chaves sensíveis em qualquer nível', () => {
    expect(
      sanitizeMetadata({ ok: 1, password: 'x', nested: { token: 't', resetToken: 'r', keep: true }, list: [{ cookie: 'c', a: 1 }] }),
    ).toEqual({ ok: 1, nested: { keep: true }, list: [{ a: 1 }] })
  })
})

describe.skipIf(!url)('Auditoria de segurança (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let ids: { admin: string; manager: string; member: string; other: string }

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  const loginAs = async (email: string, rid?: string) => {
    const a = supertest.agent(app.server)
    const r = await a.post('/api/auth/login').set(rid ? { 'x-request-id': rid } : {}).send({ email, password: PASS })
    expect(r.status).toBe(200)
    return a
  }
  const logs = (action: string) => prisma.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } })

  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    const mk = (name: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') =>
      prisma.user.create({ data: { name, email: `${name}@t.com`, role, password } })
    const [admin, manager, member, other] = await Promise.all([mk('adm', 'ADMIN'), mk('mgr', 'MANAGER'), mk('mem', 'MEMBER'), mk('oth', 'MEMBER')])
    ids = { admin: admin.id, manager: manager.id, member: member.id, other: other.id }
  })

  it('login com sucesso e falho, sem senha, com correlação e hash do email', async () => {
    await loginAs('mem@t.com', 'corr-id-12345')
    const bad = await supertest(app.server).post('/api/auth/login').send({ email: 'mem@t.com', password: 'errada-123' })
    expect(bad.status).toBe(401)
    expect(bad.headers['x-request-id']).toBeTruthy()

    const [ok, fail] = await logs('LOGIN')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', actorUserId: ids.member, requestId: 'corr-id-12345' })
    expect(fail).toMatchObject({ outcome: 'FAILURE', actorUserId: null, requestId: bad.headers['x-request-id'] })
    expect(fail.identityHash).toMatch(/^[0-9a-f]{16}$/)

    const dump = JSON.stringify(await prisma.auditLog.findMany())
    expect(dump).not.toContain(PASS)
    expect(dump).not.toContain('errada-123')
    expect(dump).not.toContain('mem@t.com')
  })

  it('x-request-id inseguro é descartado', async () => {
    const r = await supertest(app.server).get('/health').set('x-request-id', 'a b;c<x>')
    expect(r.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('logout e logout-all (com encerramento de sessões)', async () => {
    const a = await loginAs('mem@t.com')
    await a.post('/api/auth/logout')
    expect(await logs('LOGOUT')).toHaveLength(1)

    const b = await loginAs('mem@t.com')
    await b.post('/api/auth/logout-all')
    expect(await logs('LOGOUT_ALL')).toHaveLength(1)
    expect((await logs('SESSIONS_REVOKED'))[0]).toMatchObject({ targetUserId: ids.member })
  })

  it('role: alteração por ADMIN auditada; negada para MEMBER', async () => {
    const admin = await loginAs('adm@t.com')
    expect((await admin.patch(`/api/users/${ids.other}/role`).send({ role: 'MANAGER' })).status).toBe(200)
    const [ok] = await logs('ROLE_CHANGE')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', actorUserId: ids.admin, targetUserId: ids.other, metadata: { from: 'MEMBER', to: 'MANAGER' } })
    expect(await logs('SESSIONS_REVOKED')).toHaveLength(1)

    const member = await loginAs('mem@t.com')
    expect((await member.patch(`/api/users/${ids.other}/role`).send({ role: 'ADMIN' })).status).toBe(403)
    expect((await logs('ROLE_CHANGE'))[1]).toMatchObject({ outcome: 'DENIED', actorUserId: ids.member })
  })

  it('exclusão de usuário: sucesso e negado; registro sobrevive ao usuário', async () => {
    const member = await loginAs('mem@t.com')
    expect((await member.delete(`/api/users/${ids.other}`)).status).toBe(403)
    const admin = await loginAs('adm@t.com')
    expect((await admin.delete(`/api/users/${ids.other}`)).status).toBe(204)
    const [denied, ok] = await logs('USER_DELETE')
    expect(denied.outcome).toBe('DENIED')
    expect(ok).toMatchObject({ outcome: 'SUCCESS', targetUserId: ids.other })
  })

  it('projetos: criar, editar com membros, negar e excluir', async () => {
    const mgr = await loginAs('mgr@t.com')
    const created = await mgr.post('/api/projects').send({ name: 'P1', memberIds: [ids.member] })
    expect(created.status).toBe(201)
    const pid = created.body.id as string
    expect((await logs('PROJECT_CREATE'))[0]).toMatchObject({ outcome: 'SUCCESS', projectId: pid, actorUserId: ids.manager })

    expect((await mgr.put(`/api/projects/${pid}`).send({ name: 'P1b', memberIds: [ids.other] })).status).toBe(200)
    expect((await logs('PROJECT_UPDATE'))[0]).toMatchObject({ outcome: 'SUCCESS', projectId: pid })
    expect((await logs('PROJECT_MEMBERS_CHANGE'))[0].metadata).toEqual({ added: [ids.other], removed: [ids.member] })

    const outsider = await loginAs('oth@t.com')
    expect((await outsider.delete(`/api/projects/${pid}`)).status).toBe(403)
    expect((await mgr.delete(`/api/projects/${pid}`)).status).toBe(204)
    const del = await logs('PROJECT_DELETE')
    expect(del.map((d) => d.outcome)).toEqual(['DENIED', 'SUCCESS'])
  })

  it('falha ao gravar auditoria não derruba a operação', async () => {
    const spy = app.prisma.auditLog.create
    ;(app.prisma.auditLog as any).create = () => Promise.reject(new Error('db down'))
    try {
      await loginAs('mem@t.com')
    } finally {
      ;(app.prisma.auditLog as any).create = spy
    }
  })
})
