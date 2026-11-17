import { MAX_TAKE } from '../../common/pagination.js'
import { PrismaClient } from '@prisma/client'
import { CreateProjectInput, UpdateProjectInput } from './project.schema.js'
import {
  assertUsersExist,
  SessionUser,
  notFound,
  projectManageWhere,
  projectReadWhere,
} from '../../authorization/access.js'

/**
 * Lista apenas os projetos que o usuário pode ver (filtro no banco):
 * - ADMIN: todos
 * - MANAGER / MEMBER: projetos que possui ou em que é membro
 */
export async function getProjectsByUser(prisma: PrismaClient, user: SessionUser, p: { skip: number; take: number }) {
  return prisma.project.findMany({
    where: projectReadWhere(user),
    ...p,
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { tasks: true, members: true } } },
  })
}

/**
 * Cria um projeto e adiciona o criador + membros convidados como ProjectMember.
 */
export async function createProject(
  prisma: PrismaClient,
  data: CreateProjectInput,
  ownerId: string
) {
  // Garante que o criador sempre é membro — mesmo que não esteja no memberIds
  const memberIds = Array.from(new Set([ownerId, ...data.memberIds]))

  // Projeto e membros na mesma transação: membro inexistente não deixa projeto órfão
  return prisma.$transaction(async (tx) => {
    await assertUsersExist(tx, memberIds)
    const project = await tx.project.create({
      data: { name: data.name, description: data.description, ownerId },
    })
    await tx.projectMember.createMany({
      data: memberIds.map((userId) => ({ projectId: project.id, userId })),
      skipDuplicates: true,
    })
    return project
  })
}

/**
 * Fat GET — retorna projeto com dados agregados em paralelo.
 */
export async function getProjectById(
  prisma: PrismaClient,
  user: SessionUser,
  id: string
) {
  // Autorização na própria query: sem acesso, o projeto "não existe"
  const project = await prisma.project.findFirst({
    where: { AND: [{ id }, projectReadWhere(user)] },
  })
  if (!project) return null

  const [taskGroups, assigneeTasks, overdueCount, members, sprints] =
    await Promise.all([
      prisma.task.groupBy({
        by: ['status'],
        where: { projectId: id },
        _count: { id: true },
      }),
      // Workload real: busca assignee por relation (assignedToUserId)
      prisma.task.findMany({
        where: { projectId: id, assignedToUserId: { not: null } },
        select: {
          assignee: { select: { id: true, name: true } },
        },
      }),
      prisma.task.count({
        where: {
          projectId: id,
          dueDate: { lt: new Date() },
          NOT: { status: 'done' },
        },
      }),
      prisma.projectMember.findMany({
        where: { projectId: id },
        take: MAX_TAKE,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      prisma.sprint.findMany({
        where: { projectId: id },
        take: MAX_TAKE,
        orderBy: { createdAt: 'desc' },
      }),
    ])

  // Formata taskCountsByStatus como objeto { status: count }
  const taskCountsByStatus = Object.fromEntries(
    taskGroups.map((g) => [g.status, g._count.id])
  )

  // Agrega workload por assignee: { assigneeId, assigneeName, count }
  const workloadMap = new Map<string, { id: string; name: string; count: number }>()
  for (const task of assigneeTasks) {
    if (!task.assignee) continue
    const { id: uid, name } = task.assignee
    const entry = workloadMap.get(uid)
    if (entry) {
      entry.count++
    } else {
      workloadMap.set(uid, { id: uid, name, count: 1 })
    }
  }
  const workloadByAssignee = Array.from(workloadMap.values()).sort(
    (a, b) => b.count - a.count
  )

  return {
    ...project,
    taskCountsByStatus,
    workloadByAssignee,
    overdueCount,
    members: members.map((m) => m.user),
    sprints,
  }
}

/**
 * Atualiza nome/descrição e sincroniza membros, tudo em uma transação.
 * A escrita já é filtrada por projectManageWhere: sem permissão, nada é alterado.
 * O dono permanece sempre na lista de membros.
 */
export async function updateProject(
  prisma: PrismaClient,
  user: SessionUser,
  id: string,
  data: UpdateProjectInput
) {
  const { memberIds, ...projectData } = data
  const where = { AND: [{ id }, projectManageWhere(user)] }

  return prisma.$transaction(async (tx) => {
    const current = await tx.project.findFirst({ where, select: { ownerId: true } })
    if (!current) throw notFound('Projeto')

    if (memberIds !== undefined) {
      const ids = Array.from(new Set([current.ownerId, ...memberIds]))
      await assertUsersExist(tx, ids)
      await tx.projectMember.deleteMany({ where: { projectId: id } })
      await tx.projectMember.createMany({
        data: ids.map((userId) => ({ projectId: id, userId })),
      })
    }

    const { count } = await tx.project.updateMany({ where, data: projectData })
    if (count === 0) throw notFound('Projeto')
    return tx.project.findUniqueOrThrow({ where: { id } })
  })
}

/**
 * Deleta projeto — filtro de gestão no banco; cascade cuida do restante.
 */
export async function deleteProject(prisma: PrismaClient, user: SessionUser, id: string) {
  const { count } = await prisma.project.deleteMany({
    where: { AND: [{ id }, projectManageWhere(user)] },
  })
  if (count === 0) throw notFound('Projeto')
}
