import { PrismaClient } from '@prisma/client'

/**
 * Autorização por recurso.
 *
 * Toda rota que recebe o id de um projeto, tarefa, sprint ou comentário passa
 * por uma função daqui ANTES de tocar nos dados. Cada função resolve o projeto
 * dono do recurso (vínculo) e confere a relação do usuário com ele.
 *
 * Convenção de erros:
 * - 404: o recurso não existe OU o usuário não tem nenhum acesso ao projeto
 *        (não revelamos a existência de recursos alheios).
 * - 403: o usuário tem acesso ao projeto, mas não à operação pedida.
 */

export type SessionUser = {
  id: string
  role: 'ADMIN' | 'MANAGER' | 'MEMBER'
}

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} não encontrado(a)`)
export const forbidden = (msg = 'Sem permissão para esta operação') => new HttpError(403, msg)

export type ProjectAccess = {
  projectId: string
  isAdmin: boolean
  isOwner: boolean
  isMember: boolean
}

/** Carrega a relação do usuário com o projeto. 404 se não existe ou sem vínculo algum. */
export async function getProjectAccess(
  prisma: PrismaClient,
  user: SessionUser,
  projectId: string
): Promise<ProjectAccess> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      members: { where: { userId: user.id }, select: { id: true } },
    },
  })
  if (!project) throw notFound('Projeto')

  const access: ProjectAccess = {
    projectId: project.id,
    isAdmin: user.role === 'ADMIN',
    isOwner: project.ownerId === user.id,
    isMember: project.members.length > 0,
  }

  if (!access.isAdmin && !access.isOwner && !access.isMember) throw notFound('Projeto')
  return access
}

/** Leitura / colaboração: ADMIN, dono ou membro. */
export async function requireProjectMember(
  prisma: PrismaClient,
  user: SessionUser,
  projectId: string
) {
  return getProjectAccess(prisma, user, projectId)
}

/** Gestão (editar/excluir projeto, gerir sprints): ADMIN, ou dono com role MANAGER. */
export async function requireProjectManager(
  prisma: PrismaClient,
  user: SessionUser,
  projectId: string
) {
  const access = await getProjectAccess(prisma, user, projectId)
  const canManage = access.isAdmin || (access.isOwner && user.role === 'MANAGER')
  if (!canManage) throw forbidden('Apenas o dono do projeto ou um administrador pode fazer isso')
  return access
}

/** Tarefa → projeto. Retorna a tarefa e o acesso do usuário ao projeto dela. */
export async function requireTaskAccess(
  prisma: PrismaClient,
  user: SessionUser,
  taskId: string
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw notFound('Tarefa')
  const access = await getProjectAccess(prisma, user, task.projectId).catch((e) => {
    // Sem acesso ao projeto → para o cliente, a tarefa não existe
    throw e instanceof HttpError && e.statusCode === 404 ? notFound('Tarefa') : e
  })
  return { task, access }
}

/** Excluir tarefa: ADMIN, dono do projeto (MANAGER) ou criador da tarefa. */
export async function requireTaskDelete(
  prisma: PrismaClient,
  user: SessionUser,
  taskId: string
) {
  const { task, access } = await requireTaskAccess(prisma, user, taskId)
  const allowed = access.isAdmin || access.isOwner || task.userId === user.id
  if (!allowed) throw forbidden('Apenas o criador da tarefa ou o dono do projeto pode excluí-la')
  return { task, access }
}

/** Sprint → projeto. Gestão exige ADMIN/dono; leitura exige membro. */
export async function requireSprintAccess(
  prisma: PrismaClient,
  user: SessionUser,
  sprintId: string,
  mode: 'read' | 'manage'
) {
  const sprint = await prisma.sprint.findUnique({ where: { id: sprintId } })
  if (!sprint) throw notFound('Sprint')

  // Sprint legada sem projeto: só ADMIN ou quem a criou
  if (!sprint.projectId) {
    if (user.role === 'ADMIN' || sprint.userId === user.id) return { sprint }
    throw notFound('Sprint')
  }

  const check = mode === 'manage' ? requireProjectManager : requireProjectMember
  await check(prisma, user, sprint.projectId).catch((e) => {
    throw e instanceof HttpError && e.statusCode === 404 ? notFound('Sprint') : e
  })
  return { sprint }
}

/**
 * Integridade do vínculo: a sprint e o responsável informados precisam
 * pertencer ao MESMO projeto da tarefa. Evita "sequestrar" tarefas para
 * sprints/usuários de outros projetos.
 */
export async function assertTaskLinks(
  prisma: PrismaClient,
  projectId: string,
  links: { sprintId?: string | null; assignedToUserId?: string | null }
) {
  if (links.sprintId) {
    const sprint = await prisma.sprint.findUnique({
      where: { id: links.sprintId },
      select: { projectId: true },
    })
    if (!sprint || sprint.projectId !== projectId) {
      throw new HttpError(400, 'A sprint informada não pertence a este projeto')
    }
  }

  if (links.assignedToUserId) {
    const [project, member] = await Promise.all([
      prisma.project.findUnique({ where: { id: projectId }, select: { ownerId: true } }),
      prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: links.assignedToUserId } },
        select: { id: true },
      }),
    ])
    if (!member && project?.ownerId !== links.assignedToUserId) {
      throw new HttpError(400, 'O responsável informado não é membro deste projeto')
    }
  }
}
