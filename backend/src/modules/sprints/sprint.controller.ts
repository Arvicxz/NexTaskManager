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

/** Lista as sprints de um projeto (paginado). */
export async function listSprints(
  req: FastifyRequest<{ Querystring: { projectId?: string } }>,
  reply: FastifyReply
) {
  // Validação: projectId é obrigatório na query
  const { projectId } = req.query
  if (!projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  // Regra: só membros do projeto podem listar
  await requireProjectMember(req.server.prisma, req.session.user!, projectId)
  // Lê e valida a paginação da query
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  const sprints = await getSprintsByProject(req.server.prisma, projectId, page)
  return reply.send(sprints)
}

/** Cria uma sprint (só quem gerencia o projeto). */
export async function createSprintHandler(req: FastifyRequest, reply: FastifyReply) {
  // Valida o corpo da requisição
  const parsed = CreateSprintSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  // Regra: exige permissão de gestão no projeto
  await requireProjectManager(req.server.prisma, req.session.user!, parsed.data.projectId)
  const sprint = await createSprint(req.server.prisma, parsed.data, req.session.user!.id)
  return reply.status(201).send(sprint)
}

/** Atualiza uma sprint (só quem gerencia o projeto). */
export async function updateSprintHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Valida o corpo da requisição
  const parsed = UpdateSprintSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  // Regra: exige gestão no projeto da sprint
  const { sprint: existing } = await requireSprintAccess(req.server.prisma, req.session.user!, req.params.id, 'manage')
  // Regra: a sprint não pode mudar de projeto
  assertSameProject(existing.projectId, parsed.data.projectId)
  const sprint = await updateSprint(req.server.prisma, req.params.id, parsed.data)
  return reply.send(sprint)
}

/** Exclui uma sprint (só quem gerencia o projeto). */
export async function deleteSprintHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Regra: exige gestão no projeto da sprint
  await requireSprintAccess(req.server.prisma, req.session.user!, req.params.id, 'manage')
  await deleteSprint(req.server.prisma, req.params.id)
  return reply.status(204).send()
}
