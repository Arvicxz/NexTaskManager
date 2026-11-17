import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateTaskSchema, UpdateTaskSchema, ListTasksQuerySchema } from './task.schema.js'
import { getTasks, createTask, updateTask, deleteTask } from './task.service.js'
import {
  requireProjectMember,
  requireTaskAccess,
  requireTaskDelete,
  assertTaskLinks,
  assertSameProject,
  assertSprintInProject,
} from '../../authorization/access.js'

export async function listTasks(
  req: FastifyRequest<{
    Querystring: { projectId?: string; sprintId?: string; status?: string; page?: string; take?: string }
  }>,
  reply: FastifyReply
) {
  if (!req.query.projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  const parsedQuery = ListTasksQuerySchema.safeParse(req.query)
  if (!parsedQuery.success) {
    return reply.status(400).send({ message: parsedQuery.error.issues[0].message })
  }
  const { projectId, sprintId, status, page, take } = parsedQuery.data
  const { prisma } = req.server
  await requireProjectMember(prisma, req.session.user!, projectId)
  if (sprintId) await assertSprintInProject(prisma, projectId, sprintId)
  const result = await getTasks(prisma, { projectId, sprintId, status, page, take })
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
  assertSameProject(existing.projectId, (req.body as { projectId?: unknown } | null)?.projectId)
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
