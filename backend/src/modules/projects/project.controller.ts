import { parsePage } from '../../common/pagination.js'
import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateProjectSchema, UpdateProjectSchema } from './project.schema.js'
import {
  getProjectsByUser,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
} from './project.service.js'
import { HttpError, requireProjectMember, requireProjectManager } from '../../authorization/access.js'
import { audit, withAudit } from '../../audit/audit.js'

/** Lista os projetos visíveis ao usuário (paginado). */
export async function listProjects(req: FastifyRequest, reply: FastifyReply) {
  // Lê e valida a paginação da query
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  const projects = await getProjectsByUser(req.server.prisma, req.session.user!, page)
  return reply.send(projects)
}

/** Cria um projeto (só ADMIN e MANAGER). */
export async function createProjectHandler(
  req: FastifyRequest,
  reply: FastifyReply
) {
  const { role, id: userId } = req.session.user!

  // Regra: MEMBER não pode criar projetos (audita a negativa)
  if (role === 'MEMBER') {
    await audit(req, { action: 'PROJECT_CREATE', outcome: 'DENIED' })
    return reply.status(403).send({ message: 'Sem permissão para criar projetos' })
  }

  // Valida o corpo da requisição
  const parsed = CreateProjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Cria o projeto e audita com a lista final de membros
  const project = await createProject(req.server.prisma, parsed.data, userId)
  await audit(req, {
    action: 'PROJECT_CREATE',
    outcome: 'SUCCESS',
    projectId: project.id,
    metadata: { memberIds: Array.from(new Set([userId, ...parsed.data.memberIds])) },
  })
  return reply.status(201).send(project)
}

/** Retorna os detalhes de um projeto. */
export async function getProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Regra: só membros do projeto (ou ADMIN) podem ver
  await requireProjectMember(req.server.prisma, req.session.user!, req.params.id)
  const project = await getProjectById(req.server.prisma, req.session.user!, req.params.id)
  if (!project) {
    return reply.status(404).send({ message: 'Projeto não encontrado' })
  }
  return reply.send(project)
}

/** Atualiza um projeto (só quem gerencia o projeto). */
export async function updateProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { prisma } = req.server
  const user = req.session.user!
  const projectId = req.params.id
  // Membros antes/depois, preenchido só se a lista mudar
  let members: { before: string[]; after: string[] } | null = null

  // Executa a atualização com auditoria de sucesso/falha
  const project = await withAudit(req, { action: 'PROJECT_UPDATE', projectId }, async () => {
    // Regra: exige permissão de gestão no projeto
    await requireProjectManager(prisma, user, projectId)

    // Valida o corpo da requisição
    const parsed = UpdateProjectSchema.safeParse(req.body)
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0].message)

    // Busca os IDs dos membros atuais do projeto
    const idsOf = async () =>
      (await prisma.projectMember.findMany({ where: { projectId }, select: { userId: true } })).map((m) => m.userId)
    const before = parsed.data.memberIds !== undefined ? await idsOf() : null

    // Atualiza e, se havia lista de membros, guarda o estado novo
    const updated = await updateProject(prisma, user, projectId, parsed.data)
    if (before) members = { before, after: await idsOf() }
    return updated
  })

  // Mudança de membros tem trilha própria: quem entrou e quem saiu
  if (members) {
    const { before, after } = members as { before: string[]; after: string[] }
    // Calcula quem entrou e quem saiu
    const added = after.filter((id) => !before.includes(id))
    const removed = before.filter((id) => !after.includes(id))
    if (added.length || removed.length) {
      await audit(req, { action: 'PROJECT_MEMBERS_CHANGE', outcome: 'SUCCESS', projectId, metadata: { added, removed } })
    }
  }
  return reply.send(project)
}

/** Exclui um projeto (só quem gerencia o projeto). */
export async function deleteProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const projectId = req.params.id
  // Exclui com auditoria; exige permissão de gestão
  await withAudit(req, { action: 'PROJECT_DELETE', projectId }, async () => {
    await requireProjectManager(req.server.prisma, req.session.user!, projectId)
    await deleteProject(req.server.prisma, req.session.user!, projectId)
  })
  return reply.status(204).send()
}
