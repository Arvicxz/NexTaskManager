import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'

const url = process.env.TEST_DATABASE_URL
const PASS = 'password123'
const GHOST = '00000000-0000-4000-8000-000000000000'

describe.skipIf(!url)('Integridade entre entidades (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient
  let a: ReturnType<typeof supertest.agent>
  let ids: { mgr: string; mem: string; outsider: string; pA: string; pB: string; sA: string; sB: string; tA: string }

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  // Manager é dono dos projetos A e B; `mem` é membro só de A; `outsider` só de B
  beforeEach(async () => {
    const password = await bcrypt.hash(PASS, 4)
    const mk = (name: string, role: 'MANAGER' | 'MEMBER') =>
      prisma.user.create({ data: { name, email: `${name}@t.com`, role, password } })
    const [mgr, mem, outsider] = await Promise.all([mk('mgr', 'MANAGER'), mk('mem', 'MEMBER'), mk('out', 'MEMBER')])
    const pA = await prisma.project.create({ data: { name: 'A', ownerId: mgr.id } })
    const pB = await prisma.project.create({ data: { name: 'B', ownerId: mgr.id } })
    await prisma.projectMember.createMany({
      data: [
        { projectId: pA.id, userId: mgr.id }, { projectId: pA.id, userId: mem.id },
        { projectId: pB.id, userId: mgr.id }, { projectId: pB.id, userId: outsider.id },
      ],
    })
    const sA = await prisma.sprint.create({ data: { name: 'sA', projectId: pA.id, userId: mgr.id } })
    const sB = await prisma.sprint.create({ data: { name: 'sB', projectId: pB.id, userId: mgr.id } })
    const tA = await prisma.task.create({ data: { title: 'tA', projectId: pA.id, userId: mgr.id } })
    ids = { mgr: mgr.id, mem: mem.id, outsider: outsider.id, pA: pA.id, pB: pB.id, sA: sA.id, sB: sB.id, tA: tA.id }
    a = supertest.agent(app.server)
    await a.post('/api/auth/login').send({ email: 'mgr@t.com', password: PASS }).expect(200)
  })

  describe('membros de projeto', () => {
    it('criar projeto com membro inexistente → 400 e nenhum projeto órfão', async () => {
      const before = await prisma.project.count()
      const r = await a.post('/api/projects').send({ name: 'X', memberIds: [GHOST] })
      expect(r.status).toBe(400)
      expect(await prisma.project.count()).toBe(before)
    })
    it('editar projeto com membro inexistente → 400 e membros intactos', async () => {
      const r = await a.put(`/api/projects/${ids.pA}`).send({ memberIds: [GHOST] })
      expect(r.status).toBe(400)
      expect(await prisma.projectMember.count({ where: { projectId: ids.pA } })).toBe(2)
    })
    it('membros existentes são aceitos', async () => {
      expect((await a.post('/api/projects').send({ name: 'X', memberIds: [ids.mem] })).status).toBe(201)
    })
  })

  describe('tarefas', () => {
    it('sprint de outro projeto → 400 (criar e editar)', async () => {
      expect((await a.post('/api/tasks').send({ title: 't', projectId: ids.pA, sprintId: ids.sB })).status).toBe(400)
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ sprintId: ids.sB })).status).toBe(400)
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ sprintId: GHOST })).status).toBe(400)
    })
    it('responsável que não é do projeto → 400; do projeto → ok', async () => {
      expect((await a.post('/api/tasks').send({ title: 't', projectId: ids.pA, assignedToUserId: ids.outsider })).status).toBe(400)
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ assignedToUserId: ids.outsider })).status).toBe(400)
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ assignedToUserId: GHOST })).status).toBe(400)
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ assignedToUserId: ids.mem, sprintId: ids.sA })).status).toBe(200)
    })
    it('editar não move a tarefa para outro projeto', async () => {
      const r = await a.put(`/api/tasks/${ids.tA}`).send({ projectId: ids.pB, title: 'novo' })
      expect(r.status).toBe(400)
      const t = await prisma.task.findUniqueOrThrow({ where: { id: ids.tA } })
      expect(t).toMatchObject({ projectId: ids.pA, title: 'tA' })
    })
    it('projectId igual ao real é tolerado no update', async () => {
      expect((await a.put(`/api/tasks/${ids.tA}`).send({ projectId: ids.pA, title: 'novo' })).status).toBe(200)
    })
  })

  describe('filtros de listagem', () => {
    it('sprintId de outro projeto → 400; do próprio → 200', async () => {
      expect((await a.get('/api/tasks').query({ projectId: ids.pA, sprintId: ids.sB })).status).toBe(400)
      expect((await a.get('/api/tasks').query({ projectId: ids.pA, sprintId: GHOST })).status).toBe(400)
      expect((await a.get('/api/tasks').query({ projectId: ids.pA, sprintId: ids.sA })).status).toBe(200)
    })
    it('parâmetros malformados → 400 (não 500)', async () => {
      for (const q of [{ sprintId: 'x' }, { status: 'nope' }, { page: 'abc' }, { take: '0' }, { take: '501' }, { page: '-1' }]) {
        expect((await a.get('/api/tasks').query({ projectId: ids.pA, ...q })).status, JSON.stringify(q)).toBe(400)
      }
      expect((await a.get('/api/tasks').query({ projectId: 'x' })).status).toBe(400)
    })
    it('paginação válida continua funcionando', async () => {
      const r = await a.get('/api/tasks').query({ projectId: ids.pA, page: '1', take: '10', status: 'backlog' })
      expect(r.status).toBe(200)
      expect(r.body.tasks).toHaveLength(1)
    })
  })

  describe('sprints e comentários', () => {
    it('editar sprint não move para outro projeto', async () => {
      expect((await a.put(`/api/sprints/${ids.sA}`).send({ projectId: ids.pB, name: 'x' })).status).toBe(400)
      expect((await prisma.sprint.findUniqueOrThrow({ where: { id: ids.sA } })).projectId).toBe(ids.pA)
      expect((await a.put(`/api/sprints/${ids.sA}`).send({ projectId: ids.pA, name: 'x' })).status).toBe(200)
    })
    it('comentário só é criado/listado na tarefa informada, e tarefa inexistente → 404', async () => {
      expect((await a.post(`/api/tasks/${ids.tA}/comments`).send({ text: 'oi' })).status).toBe(201)
      expect(await prisma.comment.count({ where: { taskId: ids.tA } })).toBe(1)
      expect((await a.post(`/api/tasks/${GHOST}/comments`).send({ text: 'oi' })).status).toBe(404)
    })
  })
})
