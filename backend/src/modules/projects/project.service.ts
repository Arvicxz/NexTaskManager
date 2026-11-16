import { PrismaClient } from '@prisma/client'
import { CreateProjectInput, UpdateProjectInput } from './project.schema.js'

/**
 * Lista projetos de acordo com a role do usuário:
 * - ADMIN: todos os projetos
 * - MANAGER: projetos que criou (ownerId)
 * - MEMBER: projetos onde é membro
 */
export async function getProjectsByUser(
  prisma: PrismaClient,
  userId: string,
  role: string
) {
  if (role === 'ADMIN') {
    return prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tasks: true, members: true } } },
    })
  }

  if (role === 'MANAGER') {
    return prisma.project.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tasks: true, members: true } } },
    })
  }

  // MEMBER
  return prisma.project.findMany({
    where: { members: { some: { userId } } },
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
  const project = await prisma.project.create({
    data: {
      name: data.name,
      description: data.description,
      ownerId,
    },
  })

  // Garante que o criador sempre é membro — mesmo que não esteja no memberIds
  const memberIds = Array.from(new Set([ownerId, ...data.memberIds]))

  await prisma.projectMember.createMany({
    data: memberIds.map((userId) => ({ projectId: project.id, userId })),
    skipDuplicates: true,
  })

  return project
}

/**
 * Fat GET — retorna projeto com dados agregados em paralelo.
 */
export async function getProjectById(prisma: PrismaClient, id: string) {
  const [project, taskGroups, assigneeTasks, overdueCount, members, sprints] =
    await Promise.all([
      prisma.project.findUnique({ where: { id } }),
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
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      prisma.sprint.findMany({
        where: { projectId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ])

  if (!project) return null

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
 * Atualiza nome/descrição e sincroniza membros (delete-all + create-all em transação).
 */
export async function updateProject(
  prisma: PrismaClient,
  id: string,
  data: UpdateProjectInput
) {
  const { memberIds, ...projectData } = data

  const project = await prisma.project.update({
    where: { id },
    data: projectData,
  })

  if (memberIds !== undefined) {
    await prisma.$transaction([
      prisma.projectMember.deleteMany({ where: { projectId: id } }),
      prisma.projectMember.createMany({
        data: memberIds.map((userId) => ({ projectId: id, userId })),
      }),
    ])
  }

  return project
}

/**
 * Deleta projeto — cascade no schema cuida de membros, tasks, sprints e comentários.
 */
export async function deleteProject(prisma: PrismaClient, id: string) {
  return prisma.project.delete({ where: { id } })
}
