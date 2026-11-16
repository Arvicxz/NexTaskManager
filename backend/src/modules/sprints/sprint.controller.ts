import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateSprintSchema, UpdateSprintSchema } from './sprint.schema.js'
import {
  getSprintsByProject,
  createSprint,
  updateSprint,
  deleteSprint,
  ConflictError,
} from './sprint.service.js'

export async function listSprints(
  req: FastifyRequest<{ Querystring: { projectId?: string } }>,
  reply: FastifyReply
) {
  const { projectId } = req.query
  if (!projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  const sprints = await getSprintsByProject(req.server.prisma, projectId)
  return reply.send(sprints)
}

export async function createSprintHandler(req: FastifyRequest, reply: FastifyReply) {
  const parsed = CreateSprintSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const sprint = await createSprint(req.server.prisma, parsed.data, req.session.user!.id)
  return reply.status(201).send(sprint)
}

export async function updateSprintHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const parsed = UpdateSprintSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  try {
    const sprint = await updateSprint(req.server.prisma, req.params.id, parsed.data)
    return reply.send(sprint)
  } catch (err: any) {
    const status = err instanceof ConflictError ? 409 : (err.statusCode ?? 500)
    return reply.status(status).send({ message: err.message })
  }
}

export async function deleteSprintHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  try {
    await deleteSprint(req.server.prisma, req.params.id)
    return reply.status(204).send()
  } catch {
    return reply.status(404).send({ message: 'Sprint não encontrada' })
  }
}
