import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import * as authz from '../authorization/access.js'

const PASSWORD = 'password123'
const url = process.env.TEST_DATABASE_URL

// Sem banco de teste configurado, a suíte é ignorada (mesmo critério do setup.ts)
describe.skipIf(!url)('Autorização por recurso (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient

  type Agent = ReturnType<typeof supertest.agent>
  let admin: Agent, owner: Agent, member: Agent, outsider: Agent, otherManager: Agent
  let ids: {
    owner: string
    member: string
    outsider: string
    projectId: string
    otherProjectId: string
    sprintId: string
    otherSprintId: string
    taskId: string
  }

  beforeAll(async () => {
    app = await buildApp({ logger: false })
    await app.ready()
    prisma = new PrismaClient({ datasources: { db: { url } } })
  })

  afterAll(async () => {
    await prisma.$disconnect()
    await app.close()
  })

  async function createUser(email: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') {
    return prisma.user.create({
      data: { name: email, email, role, password: await bcrypt.hash(PASSWORD, 4) },
    })
  }

  async function loginAs(email: string): Promise<Agent> {
    const agent = supertest.agent(app.server)
    const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD })
    expect(res.status).toBe(200)
    return agent
  }

  // O setup limpa o banco após cada teste, então recriamos o cenário a cada um
  beforeEach(async () => {
    const [a, o, m, x, om] = await Promise.all([
      createUser('admin@t.com', 'ADMIN'),
      createUser('owner@t.com', 'MANAGER'),
      createUser('member@t.com', 'MEMBER'),
      createUser('outsider@t.com', 'MEMBER'),
      createUser('other@t.com', 'MANAGER'),
    ])

    const project = await prisma.project.create({
      data: {
        name: 'P1',
        ownerId: o.id,
        members: { create: [{ userId: o.id }, { userId: m.id }] },
      },
    })
    const otherProject = await prisma.project.create({
      data: { name: 'P2', ownerId: om.id, members: { create: [{ userId: om.id }] } },
    })
    const sprint = await prisma.sprint.create({
      data: { name: 'S1', projectId: project.id, userId: o.id },
    })
    const otherSprint = await prisma.sprint.create({
      data: { name: 'S2', projectId: otherProject.id, userId: om.id },
    })
    const task = await prisma.task.create({
      data: { title: 'T1', projectId: project.id, userId: o.id },
    })

    ids = {
      owner: o.id,
      member: m.id,
      outsider: x.id,
      projectId: project.id,
      otherProjectId: otherProject.id,
      sprintId: sprint.id,
      otherSprintId: otherSprint.id,
      taskId: task.id,
    }

    ;[admin, owner, member, outsider, otherManager] = await Promise.all([
      loginAs('admin@t.com'),
      loginAs('owner@t.com'),
      loginAs('member@t.com'),
      loginAs('outsider@t.com'),
      loginAs('other@t.com'),
    ])
    void a
  })

  describe('projetos', () => {
    it('GET: admin, dono e membro leem; estranho recebe 404', async () => {
      const path = () => `/api/projects/${ids.projectId}`
      expect((await admin.get(path())).status).toBe(200)
      expect((await owner.get(path())).status).toBe(200)
      expect((await member.get(path())).status).toBe(200)
      expect((await outsider.get(path())).status).toBe(404)
      expect((await otherManager.get(path())).status).toBe(404)
    })

    it('GET: sem sessão recebe 401', async () => {
      const res = await supertest(app.server).get(`/api/projects/${ids.projectId}`)
      expect(res.status).toBe(401)
    })

    it('PUT: dono e admin editam; membro 403; estranho 404', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await owner.put(path).send({ name: 'novo' })).status).toBe(200)
      expect((await admin.put(path).send({ name: 'novo2' })).status).toBe(200)
      expect((await member.put(path).send({ name: 'x' })).status).toBe(403)
      expect((await outsider.put(path).send({ name: 'x' })).status).toBe(404)
      // Outro MANAGER (não dono) não pode editar
      expect((await otherManager.put(path).send({ name: 'x' })).status).toBe(404)
    })

    it('DELETE: membro 403, estranho 404, dono 204', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await member.delete(path)).status).toBe(403)
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(204)
      expect(await prisma.project.findUnique({ where: { id: ids.projectId } })).toBeNull()
    })
  })

  describe('tarefas', () => {
    it('GET lista: membro vê; estranho 404', async () => {
      const q = `/api/tasks?projectId=${ids.projectId}`
      expect((await member.get(q)).status).toBe(200)
      expect((await outsider.get(q)).status).toBe(404)
    })

    it('POST: membro cria; estranho 404', async () => {
      const body = { title: 'nova', projectId: ids.projectId }
      expect((await member.post('/api/tasks').send(body)).status).toBe(201)
      expect((await outsider.post('/api/tasks').send(body)).status).toBe(404)
    })

    it('POST: rejeita sprint de outro projeto (400)', async () => {
      const res = await owner
        .post('/api/tasks')
        .send({ title: 'x', projectId: ids.projectId, sprintId: ids.otherSprintId })
      expect(res.status).toBe(400)
    })

    it('POST: rejeita responsável que não é membro (400)', async () => {
      const res = await owner
        .post('/api/tasks')
        .send({ title: 'x', projectId: ids.projectId, assignedToUserId: ids.outsider })
      expect(res.status).toBe(400)
    })

    it('PUT: membro edita; estranho 404; sprint de outro projeto 400', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await member.put(path).send({ title: 'editada' })).status).toBe(200)
      expect((await outsider.put(path).send({ title: 'x' })).status).toBe(404)
      expect((await member.put(path).send({ sprintId: ids.otherSprintId })).status).toBe(400)
      expect((await member.put(path).send({ sprintId: ids.sprintId })).status).toBe(200)
    })

    it('DELETE: membro que não criou 403; criador (dono) 204; estranho 404', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await member.delete(path)).status).toBe(403)
      expect((await owner.delete(path)).status).toBe(204)
    })

    it('DELETE: criador da tarefa (membro) pode excluir a própria', async () => {
      const mine = await member.post('/api/tasks').send({ title: 'minha', projectId: ids.projectId })
      expect((await member.delete(`/api/tasks/${mine.body.id}`)).status).toBe(204)
    })
  })

  describe('sprints', () => {
    it('GET lista: membro vê; estranho 404', async () => {
      const q = `/api/sprints?projectId=${ids.projectId}`
      expect((await member.get(q)).status).toBe(200)
      expect((await outsider.get(q)).status).toBe(404)
    })

    it('POST: dono cria; membro 403; estranho 404', async () => {
      const body = { name: 'S', projectId: ids.projectId }
      expect((await owner.post('/api/sprints').send(body)).status).toBe(201)
      expect((await member.post('/api/sprints').send(body)).status).toBe(403)
      expect((await outsider.post('/api/sprints').send(body)).status).toBe(404)
    })

    it('PUT/DELETE: dono pode; membro 403; estranho 404', async () => {
      const path = `/api/sprints/${ids.sprintId}`
      expect((await member.put(path).send({ name: 'x' })).status).toBe(403)
      expect((await outsider.put(path).send({ name: 'x' })).status).toBe(404)
      expect((await owner.put(path).send({ name: 'ok' })).status).toBe(200)
      expect((await member.delete(path)).status).toBe(403)
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(204)
    })

    it('PUT: conflito de sprint IN_PROGRESS continua 409', async () => {
      const second = await owner.post('/api/sprints').send({ name: 'S2', projectId: ids.projectId })
      await owner.put(`/api/sprints/${ids.sprintId}`).send({ status: 'IN_PROGRESS' })
      const res = await owner.put(`/api/sprints/${second.body.id}`).send({ status: 'IN_PROGRESS' })
      expect(res.status).toBe(409)
    })
  })

  describe('comentários', () => {
    it('GET/POST: membro acessa; estranho 404', async () => {
      const path = `/api/tasks/${ids.taskId}/comments`
      expect((await member.post(path).send({ text: 'oi' })).status).toBe(201)
      expect((await member.get(path)).status).toBe(200)
      expect((await outsider.get(path)).status).toBe(404)
      expect((await outsider.post(path).send({ text: 'oi' })).status).toBe(404)
    })

    it('tarefa inexistente: 404', async () => {
      const res = await member.get('/api/tasks/00000000-0000-0000-0000-000000000000/comments')
      expect(res.status).toBe(404)
    })
  })

  describe('negativos: acesso cruzado sem efeito colateral', () => {
    it('usuário A não lê projeto do usuário B (e vice-versa)', async () => {
      expect((await owner.get(`/api/projects/${ids.otherProjectId}`)).status).toBe(404)
      expect((await otherManager.get(`/api/projects/${ids.projectId}`)).status).toBe(404)
      expect((await member.get(`/api/projects/${ids.otherProjectId}`)).status).toBe(404)
    })

    it('membro não altera nem exclui o projeto', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await member.put(path).send({ name: 'hack' })).status).toBe(403)
      expect((await member.delete(path)).status).toBe(403)
      const p = await prisma.project.findUnique({ where: { id: ids.projectId } })
      expect(p?.name).toBe('P1')
    })

    it('manager não altera nem exclui projeto de outro manager', async () => {
      const path = `/api/projects/${ids.otherProjectId}`
      expect((await owner.put(path).send({ name: 'hack' })).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(404)
      const p = await prisma.project.findUnique({ where: { id: ids.otherProjectId } })
      expect(p?.name).toBe('P2')
    })

    it('usuário não cria tarefa em projeto externo', async () => {
      const body = { title: 'intrusa', projectId: ids.otherProjectId }
      expect((await owner.post('/api/tasks').send(body)).status).toBe(404)
      expect((await member.post('/api/tasks').send(body)).status).toBe(404)
      expect(await prisma.task.count({ where: { projectId: ids.otherProjectId } })).toBe(0)
    })

    it('usuário não edita nem exclui tarefa externa', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await otherManager.put(path).send({ title: 'hack' })).status).toBe(404)
      expect((await otherManager.delete(path)).status).toBe(404)
      const t = await prisma.task.findUnique({ where: { id: ids.taskId } })
      expect(t?.title).toBe('T1')
    })

    it('usuário não exclui nem altera sprint externa', async () => {
      const path = `/api/sprints/${ids.sprintId}`
      expect((await otherManager.put(path).send({ name: 'hack' })).status).toBe(404)
      expect((await otherManager.delete(path)).status).toBe(404)
      const s = await prisma.sprint.findUnique({ where: { id: ids.sprintId } })
      expect(s?.name).toBe('S1')
    })

    it('usuário não cria sprint em projeto externo', async () => {
      const res = await owner
        .post('/api/sprints')
        .send({ name: 'intrusa', projectId: ids.otherProjectId })
      expect(res.status).toBe(404)
      expect(await prisma.sprint.count({ where: { projectId: ids.otherProjectId } })).toBe(1)
    })

    it('usuário não lê nem cria comentário fora do projeto', async () => {
      const path = `/api/tasks/${ids.taskId}/comments`
      expect((await otherManager.get(path)).status).toBe(404)
      expect((await otherManager.post(path).send({ text: 'intruso' })).status).toBe(404)
      expect((await outsider.post(path).send({ text: 'intruso' })).status).toBe(404)
      expect(await prisma.comment.count({ where: { taskId: ids.taskId } })).toBe(0)
    })
  })

  describe('predicados can* (módulo central)', () => {
    const u = (id: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') => ({ id, role })

    it('canAccessProject / canManageProject', async () => {
      const m = u(ids.member, 'MEMBER')
      const o = u(ids.owner, 'MANAGER')
      const x = u(ids.outsider, 'MEMBER')
      expect(await authz.canAccessProject(prisma, m, ids.projectId)).toBe(true)
      expect(await authz.canManageProject(prisma, m, ids.projectId)).toBe(false)
      expect(await authz.canManageProject(prisma, o, ids.projectId)).toBe(true)
      expect(await authz.canManageProject(prisma, o, ids.otherProjectId)).toBe(false)
      expect(await authz.canAccessProject(prisma, x, ids.projectId)).toBe(false)
    })

    it('canAccessTask / canManageSprint', async () => {
      const m = u(ids.member, 'MEMBER')
      const o = u(ids.owner, 'MANAGER')
      const x = u(ids.outsider, 'MEMBER')
      expect(await authz.canAccessTask(prisma, m, ids.taskId)).toBe(true)
      expect(await authz.canAccessTask(prisma, x, ids.taskId)).toBe(false)
      expect(await authz.canManageSprint(prisma, o, ids.sprintId)).toBe(true)
      expect(await authz.canManageSprint(prisma, m, ids.sprintId)).toBe(false)
      expect(await authz.canManageSprint(prisma, o, ids.otherSprintId)).toBe(false)
    })
  })

  describe('sessão: role atualizada e revogação', () => {
    it('rebaixar role no banco vale imediatamente, sem novo login', async () => {
      expect((await owner.put(`/api/projects/${ids.projectId}`).send({ name: 'a' })).status).toBe(200)
      await prisma.user.update({ where: { id: ids.owner }, data: { role: 'MEMBER' } })
      expect((await owner.put(`/api/projects/${ids.projectId}`).send({ name: 'b' })).status).toBe(403)
      expect((await owner.get('/api/auth/me')).body.role).toBe('MEMBER')
    })

    it('incrementar sessionVersion invalida a sessão (401)', async () => {
      await prisma.user.update({ where: { id: ids.member }, data: { sessionVersion: { increment: 1 } } })
      expect((await member.get(`/api/projects/${ids.projectId}`)).status).toBe(401)
      expect((await member.get('/api/auth/me')).status).toBe(401)
    })

    it('usuário removido perde a sessão (401)', async () => {
      await prisma.comment.deleteMany()
      await prisma.projectMember.deleteMany({ where: { userId: ids.outsider } })
      await prisma.user.delete({ where: { id: ids.outsider } })
      expect((await outsider.get('/api/auth/me')).status).toBe(401)
    })

    it('logout-all encerra todos os dispositivos', async () => {
      const second = await loginAs('member@t.com')
      expect((await member.post('/api/auth/logout-all')).status).toBe(200)
      expect((await member.get('/api/auth/me')).status).toBe(401)
      expect((await second.get('/api/auth/me')).status).toBe(401)
      const again = await loginAs('member@t.com')
      expect((await again.get('/api/auth/me')).status).toBe(200)
    })

    it('logout-all sem sessão: 401', async () => {
      expect((await supertest(app.server).post('/api/auth/logout-all')).status).toBe(401)
    })
  })
})
