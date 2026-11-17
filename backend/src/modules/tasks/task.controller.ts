import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateTaskSchema, UpdateTaskSchema } from './task.schema.js'
import { getTasks, createTask, updateTask, deleteTask } from './task.service.js'
import {
  requireProjectMember,
  requireTaskAccess,
  requireTaskDelete,
  assertTaskLinks,
} from '../../authorization/access.js'

export async function listTasks(
  req: FastifyRequest<{
    Querystring: { projectId?: string; sprintId?: string; status?: string; page?: string; take?: string }
  }>,
  reply: FastifyReply
) {
  const { projectId, sprintId, status, page, take } = req.query
  if (!projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  await requireProjectMember(req.server.prisma, req.session.user!, projectId)
  const result = await getTasks(req.server.prisma, {
    projectId,
    sprintId,
    status,
    page: page ? Number(page) : 1,
    take: take ? Number(take) : 50,
  })
  return reply.send(result)
}

export async function createTaskHandler(req: FastifyRequest, reply: FastifyReply) {
  const parsed = CreateTaskSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { prisma } = req.server
  await requireProjectMember(prisma, req.session.user!, parsed.data.projectId)
  await assertTaskLinks(prisma, parsed.data.projectId, parsed.data)
  const task = await createTask(prisma, parsed.data, req.session.user!.id)
  return reply.status(201).send(task)
}

export async function updateTaskHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const parsed = UpdateTaskSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { prisma } = req.server
  const { task: existing } = await requireTaskAccess(prisma, req.session.user!, req.params.id)
  await assertTaskLinks(prisma, existing.projectId, parsed.data)
  const task = await updateTask(prisma, req.params.id, existing.projectId, parsed.data, req.session.user!.id)
  return reply.send(task)
}

export async function deleteTaskHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { task } = await requireTaskDelete(req.server.prisma, req.session.user!, req.params.id)
  await deleteTask(req.server.prisma, req.params.id, task.projectId)
  return reply.status(204).send()
}
