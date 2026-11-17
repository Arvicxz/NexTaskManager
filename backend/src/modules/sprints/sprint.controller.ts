import { parsePage } from '../../common/pagination.js'
import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateSprintSchema, UpdateSprintSchema } from './sprint.schema.js'
import {
  getSprintsByProject,
  createSprint,
  updateSprint,
  deleteSprint,
} from './sprint.service.js'
import {
  requireProjectMember,
  requireProjectManager,
  requireSprintAccess,
  assertSameProject,
} from '../../authorization/access.js'

export async function listSprints(
  req: FastifyRequest<{ Querystring: { projectId?: string } }>,
  reply: FastifyReply
) {
  const { projectId } = req.query
  if (!projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  await requireProjectMember(req.server.prisma, req.session.user!, projectId)
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  const sprints = await getSprintsByProject(req.server.prisma, projectId, page)
  return reply.send(sprints)
}

export async function createSprintHandler(req: FastifyRequest, reply: FastifyReply) {
  const parsed = CreateSprintSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  await requireProjectManager(req.server.prisma, req.session.user!, parsed.data.projectId)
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
  const { sprint: existing } = await requireSprintAccess(req.server.prisma, req.session.user!, req.params.id, 'manage')
  assertSameProject(existing.projectId, parsed.data.projectId)
  const sprint = await updateSprint(req.server.prisma, req.params.id, parsed.data)
  return reply.send(sprint)
}

export async function deleteSprintHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  await requireSprintAccess(req.server.prisma, req.session.user!, req.params.id, 'manage')
  await deleteSprint(req.server.prisma, req.params.id)
  return reply.status(204).send()
}
