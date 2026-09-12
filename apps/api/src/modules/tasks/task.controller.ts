import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateTaskSchema, UpdateTaskSchema } from './task.schema.js'
import { getTasks, createTask, updateTask, deleteTask } from './task.service.js'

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
  const task = await createTask(req.server.prisma, parsed.data, req.session.user!.id)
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
  try {
    const task = await updateTask(
      req.server.prisma,
      req.params.id,
      parsed.data,
      req.session.user!.id
    )
    return reply.send(task)
  } catch (err: any) {
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}

export async function deleteTaskHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  try {
    await deleteTask(req.server.prisma, req.params.id)
    return reply.status(204).send()
  } catch (err: any) {
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}
