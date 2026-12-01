import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import * as authz from '../authorization/access.js'

// Senha padrão dos usuários e URL do banco de teste
const PASSWORD = 'password123'
const url = process.env.TEST_DATABASE_URL

// Sem banco de teste configurado, a suíte é ignorada (mesmo critério do setup.ts)
// Testa quem pode ler/editar/excluir cada recurso
describe.skipIf(!url)('Autorização por recurso (integração)', () => {
  let app: FastifyInstance
  let prisma: PrismaClient

  // Clientes HTTP já logados, um por perfil
  type Agent = ReturnType<typeof supertest.agent>
  let admin: Agent, owner: Agent, member: Agent, outsider: Agent, otherManager: Agent
  // IDs do cenário montado antes de cada teste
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

  // Helper: cria usuário com o role dado e a senha padrão
  async function createUser(email: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') {
    return prisma.user.create({
      data: { name: email, email, role, password: await bcrypt.hash(PASSWORD, 4) },
    })
  }

  // Helper: loga com o email dado e devolve o agent
  async function loginAs(email: string): Promise<Agent> {
    const agent = supertest.agent(app.server)
    const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD })
    expect(res.status).toBe(200)
    return agent
  }

  // O setup limpa o banco após cada teste, então recriamos o cenário a cada um
  beforeEach(async () => {
    // Prepara: admin, dono (manager), membro, estranho e outro manager
    const [a, o, m, x, om] = await Promise.all([
      createUser('admin@t.com', 'ADMIN'),
      createUser('owner@t.com', 'MANAGER'),
      createUser('member@t.com', 'MEMBER'),
      createUser('outsider@t.com', 'MEMBER'),
      createUser('other@t.com', 'MANAGER'),
    ])

    // Projeto P1 do dono, com o membro; P2 do outro manager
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
    // Uma sprint em cada projeto
    const sprint = await prisma.sprint.create({
      data: { name: 'S1', projectId: project.id, userId: o.id },
    })
    const otherSprint = await prisma.sprint.create({
      data: { name: 'S2', projectId: otherProject.id, userId: om.id },
    })
    // Uma tarefa em P1, criada pelo dono
    const task = await prisma.task.create({
      data: { title: 'T1', projectId: project.id, userId: o.id },
    })

    // Guarda os IDs para usar nos testes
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

    // Loga todos os perfis
    ;[admin, owner, member, outsider, otherManager] = await Promise.all([
      loginAs('admin@t.com'),
      loginAs('owner@t.com'),
      loginAs('member@t.com'),
      loginAs('outsider@t.com'),
      loginAs('other@t.com'),
    ])
    void a
  })

  // Regras de acesso a projetos
  describe('projetos', () => {
    // Garante que só quem participa (ou admin) vê o projeto
    it('GET: admin, dono e membro leem; estranho recebe 404', async () => {
      const path = () => `/api/projects/${ids.projectId}`
      expect((await admin.get(path())).status).toBe(200)
      expect((await owner.get(path())).status).toBe(200)
      expect((await member.get(path())).status).toBe(200)
      expect((await outsider.get(path())).status).toBe(404)
      expect((await otherManager.get(path())).status).toBe(404)
    })

    // Garante que sem login a resposta é 401
    it('GET: sem sessão recebe 401', async () => {
      const res = await supertest(app.server).get(`/api/projects/${ids.projectId}`)
      expect(res.status).toBe(401)
    })

    // Garante que só dono e admin editam o projeto
    it('PUT: dono e admin editam; membro 403; estranho 404', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await owner.put(path).send({ name: 'novo' })).status).toBe(200)
      expect((await admin.put(path).send({ name: 'novo2' })).status).toBe(200)
      expect((await member.put(path).send({ name: 'x' })).status).toBe(403)
      expect((await outsider.put(path).send({ name: 'x' })).status).toBe(404)
      // Outro MANAGER (não dono) não pode editar
      expect((await otherManager.put(path).send({ name: 'x' })).status).toBe(404)
    })

    // Garante que só o dono exclui e o projeto some do banco
    it('DELETE: membro 403, estranho 404, dono 204', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await member.delete(path)).status).toBe(403)
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(204)
      expect(await prisma.project.findUnique({ where: { id: ids.projectId } })).toBeNull()
    })
  })

  // Regras de acesso a tarefas
  describe('tarefas', () => {
    // Garante que só membros listam as tarefas do projeto
    it('GET lista: membro vê; estranho 404', async () => {
      const q = `/api/tasks?projectId=${ids.projectId}`
      expect((await member.get(q)).status).toBe(200)
      expect((await outsider.get(q)).status).toBe(404)
    })

    // Garante que só membros criam tarefas no projeto
    it('POST: membro cria; estranho 404', async () => {
      const body = { title: 'nova', projectId: ids.projectId }
      expect((await member.post('/api/tasks').send(body)).status).toBe(201)
      expect((await outsider.post('/api/tasks').send(body)).status).toBe(404)
    })

    // Garante que a sprint precisa ser do mesmo projeto da tarefa
    it('POST: rejeita sprint de outro projeto (400)', async () => {
      const res = await owner
        .post('/api/tasks')
        .send({ title: 'x', projectId: ids.projectId, sprintId: ids.otherSprintId })
      expect(res.status).toBe(400)
    })

    // Garante que o responsável precisa ser membro do projeto
    it('POST: rejeita responsável que não é membro (400)', async () => {
      const res = await owner
        .post('/api/tasks')
        .send({ title: 'x', projectId: ids.projectId, assignedToUserId: ids.outsider })
      expect(res.status).toBe(400)
    })

    // Garante quem edita a tarefa e que a sprint deve ser do projeto
    it('PUT: membro edita; estranho 404; sprint de outro projeto 400', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await member.put(path).send({ title: 'editada' })).status).toBe(200)
      expect((await outsider.put(path).send({ title: 'x' })).status).toBe(404)
      expect((await member.put(path).send({ sprintId: ids.otherSprintId })).status).toBe(400)
      expect((await member.put(path).send({ sprintId: ids.sprintId })).status).toBe(200)
    })

    // Garante que membro não exclui tarefa de outro; o dono exclui
    it('DELETE: membro que não criou 403; criador (dono) 204; estranho 404', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await member.delete(path)).status).toBe(403)
      expect((await owner.delete(path)).status).toBe(204)
    })

    // Garante que o membro exclui a tarefa que ele criou
    it('DELETE: criador da tarefa (membro) pode excluir a própria', async () => {
      // Prepara: membro cria uma tarefa
      const mine = await member.post('/api/tasks').send({ title: 'minha', projectId: ids.projectId })
      // Executa e verifica: exclusão com 204
      expect((await member.delete(`/api/tasks/${mine.body.id}`)).status).toBe(204)
    })
  })

  // Regras de acesso a sprints
  describe('sprints', () => {
    // Garante que só membros listam as sprints do projeto
    it('GET lista: membro vê; estranho 404', async () => {
      const q = `/api/sprints?projectId=${ids.projectId}`
      expect((await member.get(q)).status).toBe(200)
      expect((await outsider.get(q)).status).toBe(404)
    })

    // Garante que só o dono cria sprint
    it('POST: dono cria; membro 403; estranho 404', async () => {
      const body = { name: 'S', projectId: ids.projectId }
      expect((await owner.post('/api/sprints').send(body)).status).toBe(201)
      expect((await member.post('/api/sprints').send(body)).status).toBe(403)
      expect((await outsider.post('/api/sprints').send(body)).status).toBe(404)
    })

    // Garante que só o dono edita e exclui a sprint
    it('PUT/DELETE: dono pode; membro 403; estranho 404', async () => {
      const path = `/api/sprints/${ids.sprintId}`
      expect((await member.put(path).send({ name: 'x' })).status).toBe(403)
      expect((await outsider.put(path).send({ name: 'x' })).status).toBe(404)
      expect((await owner.put(path).send({ name: 'ok' })).status).toBe(200)
      expect((await member.delete(path)).status).toBe(403)
      expect((await outsider.delete(path)).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(204)
    })

    // Garante que só uma sprint fica IN_PROGRESS por projeto
    it('PUT: conflito de sprint IN_PROGRESS continua 409', async () => {
      // Prepara: cria 2ª sprint e inicia a 1ª
      const second = await owner.post('/api/sprints').send({ name: 'S2', projectId: ids.projectId })
      await owner.put(`/api/sprints/${ids.sprintId}`).send({ status: 'IN_PROGRESS' })
      // Executa: tenta iniciar a 2ª também
      const res = await owner.put(`/api/sprints/${second.body.id}`).send({ status: 'IN_PROGRESS' })
      // Verifica: conflito
      expect(res.status).toBe(409)
    })
  })

  // Regras de acesso a comentários
  describe('comentários', () => {
    // Garante que só membros comentam e leem comentários
    it('GET/POST: membro acessa; estranho 404', async () => {
      const path = `/api/tasks/${ids.taskId}/comments`
      expect((await member.post(path).send({ text: 'oi' })).status).toBe(201)
      expect((await member.get(path)).status).toBe(200)
      expect((await outsider.get(path)).status).toBe(404)
      expect((await outsider.post(path).send({ text: 'oi' })).status).toBe(404)
    })

    // Garante 404 para comentários de tarefa que não existe
    it('tarefa inexistente: 404', async () => {
      const res = await member.get('/api/tasks/00000000-0000-0000-0000-000000000000/comments')
      expect(res.status).toBe(404)
    })
  })

  // Tentativas de acesso indevido: devem falhar e não mudar nada no banco
  describe('negativos: acesso cruzado sem efeito colateral', () => {
    // Garante que ninguém vê projeto de que não participa
    it('usuário A não lê projeto do usuário B (e vice-versa)', async () => {
      expect((await owner.get(`/api/projects/${ids.otherProjectId}`)).status).toBe(404)
      expect((await otherManager.get(`/api/projects/${ids.projectId}`)).status).toBe(404)
      expect((await member.get(`/api/projects/${ids.otherProjectId}`)).status).toBe(404)
    })

    // Garante que o membro não muda nem apaga o projeto
    it('membro não altera nem exclui o projeto', async () => {
      const path = `/api/projects/${ids.projectId}`
      expect((await member.put(path).send({ name: 'hack' })).status).toBe(403)
      expect((await member.delete(path)).status).toBe(403)
      // Verifica: nome do projeto não mudou
      const p = await prisma.project.findUnique({ where: { id: ids.projectId } })
      expect(p?.name).toBe('P1')
    })

    // Garante que um manager não mexe no projeto de outro
    it('manager não altera nem exclui projeto de outro manager', async () => {
      const path = `/api/projects/${ids.otherProjectId}`
      expect((await owner.put(path).send({ name: 'hack' })).status).toBe(404)
      expect((await owner.delete(path)).status).toBe(404)
      // Verifica: projeto continua igual
      const p = await prisma.project.findUnique({ where: { id: ids.otherProjectId } })
      expect(p?.name).toBe('P2')
    })

    // Garante que não dá para criar tarefa em projeto alheio
    it('usuário não cria tarefa em projeto externo', async () => {
      const body = { title: 'intrusa', projectId: ids.otherProjectId }
      expect((await owner.post('/api/tasks').send(body)).status).toBe(404)
      expect((await member.post('/api/tasks').send(body)).status).toBe(404)
      // Verifica: nenhuma tarefa criada
      expect(await prisma.task.count({ where: { projectId: ids.otherProjectId } })).toBe(0)
    })

    // Garante que não dá para mexer em tarefa de projeto alheio
    it('usuário não edita nem exclui tarefa externa', async () => {
      const path = `/api/tasks/${ids.taskId}`
      expect((await otherManager.put(path).send({ title: 'hack' })).status).toBe(404)
      expect((await otherManager.delete(path)).status).toBe(404)
      // Verifica: tarefa continua igual
      const t = await prisma.task.findUnique({ where: { id: ids.taskId } })
      expect(t?.title).toBe('T1')
    })

    // Garante que não dá para mexer em sprint de projeto alheio
    it('usuário não exclui nem altera sprint externa', async () => {
      const path = `/api/sprints/${ids.sprintId}`
      expect((await otherManager.put(path).send({ name: 'hack' })).status).toBe(404)
      expect((await otherManager.delete(path)).status).toBe(404)
      // Verifica: sprint continua igual
      const s = await prisma.sprint.findUnique({ where: { id: ids.sprintId } })
      expect(s?.name).toBe('S1')
    })

    // Garante que não dá para criar sprint em projeto alheio
    it('usuário não cria sprint em projeto externo', async () => {
      const res = await owner
        .post('/api/sprints')
        .send({ name: 'intrusa', projectId: ids.otherProjectId })
      expect(res.status).toBe(404)
      // Verifica: P2 continua só com a sprint original
      expect(await prisma.sprint.count({ where: { projectId: ids.otherProjectId } })).toBe(1)
    })

    // Garante que quem está fora do projeto não lê nem comenta
    it('usuário não lê nem cria comentário fora do projeto', async () => {
      const path = `/api/tasks/${ids.taskId}/comments`
      expect((await otherManager.get(path)).status).toBe(404)
      expect((await otherManager.post(path).send({ text: 'intruso' })).status).toBe(404)
      expect((await outsider.post(path).send({ text: 'intruso' })).status).toBe(404)
      // Verifica: nenhum comentário criado
      expect(await prisma.comment.count({ where: { taskId: ids.taskId } })).toBe(0)
    })
  })

  // Testa direto as funções de permissão do módulo access
  describe('predicados can* (módulo central)', () => {
    // Helper: monta o usuário mínimo (id + role)
    const u = (id: string, role: 'ADMIN' | 'MANAGER' | 'MEMBER') => ({ id, role })

    // Garante: membro acessa mas não gerencia; dono gerencia só o seu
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

    // Garante: membro acessa a tarefa; só o dono gerencia a sprint dele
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

  // A sessão sempre reflete o estado atual do usuário no banco
  describe('sessão: role atualizada e revogação', () => {
    // Garante que mudar o role no banco já afeta a sessão aberta
    it('rebaixar role no banco vale imediatamente, sem novo login', async () => {
      // Prepara: dono ainda consegue editar
      expect((await owner.put(`/api/projects/${ids.projectId}`).send({ name: 'a' })).status).toBe(200)
      // Executa: rebaixa o dono para MEMBER direto no banco
      await prisma.user.update({ where: { id: ids.owner }, data: { role: 'MEMBER' } })
      // Verifica: edição passa a dar 403 e /me mostra o novo role
      expect((await owner.put(`/api/projects/${ids.projectId}`).send({ name: 'b' })).status).toBe(403)
      expect((await owner.get('/api/auth/me')).body.role).toBe('MEMBER')
    })

    // Garante que subir o sessionVersion derruba as sessões
    it('incrementar sessionVersion invalida a sessão (401)', async () => {
      await prisma.user.update({ where: { id: ids.member }, data: { sessionVersion: { increment: 1 } } })
      expect((await member.get(`/api/projects/${ids.projectId}`)).status).toBe(401)
      expect((await member.get('/api/auth/me')).status).toBe(401)
    })

    // Garante que apagar o usuário derruba a sessão dele
    it('usuário removido perde a sessão (401)', async () => {
      // Prepara: remove dependências e apaga o usuário
      await prisma.comment.deleteMany()
      await prisma.projectMember.deleteMany({ where: { userId: ids.outsider } })
      await prisma.user.delete({ where: { id: ids.outsider } })
      // Verifica: sessão dele não vale mais
      expect((await outsider.get('/api/auth/me')).status).toBe(401)
    })

    // Garante que logout-all derruba todas as sessões, mas permite novo login
    it('logout-all encerra todos os dispositivos', async () => {
      // Prepara: membro logado em um segundo "dispositivo"
      const second = await loginAs('member@t.com')
      // Executa: logout-all
      expect((await member.post('/api/auth/logout-all')).status).toBe(200)
      // Verifica: as duas sessões caíram
      expect((await member.get('/api/auth/me')).status).toBe(401)
      expect((await second.get('/api/auth/me')).status).toBe(401)
      // Verifica: um novo login funciona normalmente
      const again = await loginAs('member@t.com')
      expect((await again.get('/api/auth/me')).status).toBe(200)
    })

    // Garante que logout-all exige estar logado
    it('logout-all sem sessão: 401', async () => {
      expect((await supertest(app.server).post('/api/auth/logout-all')).status).toBe(401)
    })
  })
})
