import { Prisma, PrismaClient } from '@prisma/client'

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

// Usuário da sessão (o mínimo para autorizar)
export type SessionUser = {
  id: string
  role: 'ADMIN' | 'MANAGER' | 'MEMBER'
}

/** Erro HTTP com status, tratado pelo handler de erros. */
export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

// Atalhos para os erros mais comuns
export const notFound = (what: string) => new HttpError(404, `${what} não encontrado(a)`)
export const forbidden = (msg = 'Sem permissão para esta operação') => new HttpError(403, msg)

// Relação do usuário com um projeto
export type ProjectAccess = {
  projectId: string
  isAdmin: boolean
  isOwner: boolean
  isMember: boolean
}

/**
 * Filtros de autorização aplicados DIRETAMENTE na query (nunca buscar por id
 * e decidir depois).
 *
 * - Leitura: ADMIN vê tudo; demais veem projetos que possuem ou em que são membros.
 * - Gestão (editar/excluir/gerir membros): ADMIN, ou dono com role MANAGER.
 *   Role MEMBER nunca gere projetos, mesmo que conste como dono.
 */
export function projectReadWhere(user: SessionUser): Prisma.ProjectWhereInput {
  if (user.role === 'ADMIN') return {}
  return { OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] }
}

/** Filtro dos projetos que o usuário pode gerir. */
export function projectManageWhere(user: SessionUser): Prisma.ProjectWhereInput {
  if (user.role === 'ADMIN') return {}
  if (user.role === 'MANAGER') return { ownerId: user.id }
  return { id: { in: [] } } // nenhum projeto
}

/** Carrega a relação do usuário com o projeto. 404 se não existe ou sem vínculo algum. */
export async function getProjectAccess(
  prisma: PrismaClient,
  user: SessionUser,
  projectId: string
): Promise<ProjectAccess> {
  // Busca o projeto já filtrando pela permissão de leitura
  const project = await prisma.project.findFirst({
    where: { AND: [{ id: projectId }, projectReadWhere(user)] },
    select: {
      id: true,
      ownerId: true,
      members: { where: { userId: user.id }, select: { id: true } },
    },
  })
  if (!project) throw notFound('Projeto')

  // Monta os papéis do usuário no projeto
  const access: ProjectAccess = {
    projectId: project.id,
    isAdmin: user.role === 'ADMIN',
    isOwner: project.ownerId === user.id,
    isMember: project.members.length > 0,
  }

  // Sem nenhum vínculo: trata como inexistente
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
  // Primeiro garante acesso de leitura
  const access = await getProjectAccess(prisma, user, projectId)
  // Depois confere se pode gerir
  const canManage = await prisma.project.count({
    where: { AND: [{ id: projectId }, projectManageWhere(user)] },
  })
  if (!canManage) throw forbidden('Apenas o dono do projeto ou um administrador pode fazer isso')
  return access
}

/** Tarefa → projeto. Retorna a tarefa e o acesso do usuário ao projeto dela. */
export async function requireTaskAccess(
  prisma: PrismaClient,
  user: SessionUser,
  taskId: string
) {
  // Busca a tarefa
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw notFound('Tarefa')
  // Confere o acesso ao projeto da tarefa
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
  // Regra: admin, dono do projeto ou criador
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
  // Busca a sprint
  const sprint = await prisma.sprint.findUnique({ where: { id: sprintId } })
  if (!sprint) throw notFound('Sprint')

  // Sprint legada sem projeto: só ADMIN ou quem a criou
  if (!sprint.projectId) {
    if (user.role === 'ADMIN' || sprint.userId === user.id) return { sprint }
    throw notFound('Sprint')
  }

  // Escolhe a checagem pelo modo (gerir ou ler)
  const check = mode === 'manage' ? requireProjectManager : requireProjectMember
  // Sem acesso ao projeto: a sprint "não existe"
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
  // Sprint informada precisa ser do mesmo projeto
  if (links.sprintId) {
    const sprint = await prisma.sprint.findUnique({
      where: { id: links.sprintId },
      select: { projectId: true },
    })
    if (!sprint || sprint.projectId !== projectId) {
      throw new HttpError(400, 'A sprint informada não pertence a este projeto')
    }
  }

  // Responsável precisa ser membro ou dono do projeto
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

/**
 * Predicados booleanos (can*): mesma regra das funções require*, mas devolvem
 * true/false em vez de lançar. Úteis para decisões condicionais (ex.: montar
 * flags de permissão na resposta). Erros que NÃO são de autorização (ex.: falha
 * de banco) continuam sendo lançados.
 */
async function toBoolean(check: () => Promise<unknown>): Promise<boolean> {
  try {
    await check()
    return true
  } catch (e) {
    // Erros de permissão viram false; outros sobem
    if (e instanceof HttpError && (e.statusCode === 403 || e.statusCode === 404)) return false
    throw e
  }
}

// Versões booleanas de cada checagem
export const canAccessProject = (prisma: PrismaClient, user: SessionUser, projectId: string) =>
  toBoolean(() => requireProjectMember(prisma, user, projectId))

export const canManageProject = (prisma: PrismaClient, user: SessionUser, projectId: string) =>
  toBoolean(() => requireProjectManager(prisma, user, projectId))

export const canAccessTask = (prisma: PrismaClient, user: SessionUser, taskId: string) =>
  toBoolean(() => requireTaskAccess(prisma, user, taskId))

export const canDeleteTask = (prisma: PrismaClient, user: SessionUser, taskId: string) =>
  toBoolean(() => requireTaskDelete(prisma, user, taskId))

export const canAccessSprint = (prisma: PrismaClient, user: SessionUser, sprintId: string) =>
  toBoolean(() => requireSprintAccess(prisma, user, sprintId, 'read'))

export const canManageSprint = (prisma: PrismaClient, user: SessionUser, sprintId: string) =>
  toBoolean(() => requireSprintAccess(prisma, user, sprintId, 'manage'))

/** Todos os usuários informados precisam existir (evita violação de FK → 500). */
export async function assertUsersExist(
  db: Pick<PrismaClient, 'user'>,
  userIds: string[],
  message = 'Um ou mais membros informados não existem'
) {
  // Remove ids repetidos
  const ids = Array.from(new Set(userIds))
  if (ids.length === 0) return
  // Conta quantos existem e compara
  const found = await db.user.count({ where: { id: { in: ids } } })
  if (found !== ids.length) throw new HttpError(400, message)
}

/**
 * Um recurso existente não pode ser movido para outro projeto: se o corpo trouxer um
 * projectId diferente do real, a requisição é rejeitada (em vez de ser ignorada em silêncio).
 */
export function assertSameProject(actualProjectId: string | null, bodyProjectId: unknown) {
  // Campo ausente: nada a validar
  if (bodyProjectId === undefined) return
  if (bodyProjectId !== actualProjectId) {
    throw new HttpError(400, 'projectId não corresponde ao projeto do recurso')
  }
}

/** Filtro por sprint: a sprint informada precisa pertencer ao projeto consultado. */
export async function assertSprintInProject(prisma: PrismaClient, projectId: string, sprintId: string) {
  const sprint = await prisma.sprint.findUnique({ where: { id: sprintId }, select: { projectId: true } })
  if (!sprint || sprint.projectId !== projectId) {
    throw new HttpError(400, 'A sprint informada não pertence a este projeto')
  }
}
