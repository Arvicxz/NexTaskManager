import { PrismaClient } from '@prisma/client'
import { CreateTaskInput, UpdateTaskInput } from './task.schema.js'

interface GetTasksFilters {
  projectId: string
  sprintId?: string
  status?: string
  page?: number
  take?: number
}

export async function getTasks(prisma: PrismaClient, filters: GetTasksFilters) {
  const { projectId, sprintId, status, page = 1, take = 50 } = filters
  const skip = (page - 1) * take

  const where = {
    projectId,
    ...(sprintId ? { sprintId } : {}),
    ...(status ? { status: status as any } : {}),
  }

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        creator: { select: { id: true, name: true } },
      },
    }),
    prisma.task.count({ where }),
  ])

  return { tasks, total, page, take }
}

export async function createTask(
  prisma: PrismaClient,
  data: CreateTaskInput,
  userId: string
) {
  // NUNCA aceita createdAt do cliente — gerado pelo banco
  return prisma.task.create({
    data: {
      title: data.title,
      projectId: data.projectId,
      description: data.description,
      status: data.status ?? 'backlog',
      priority: data.priority ?? 'medium',
      sprintId: data.sprintId,
      assignedToUserId: data.assignedToUserId,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      userId, // criador
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  })
}

export async function updateTask(
  prisma: PrismaClient,
  id: string,
  projectId: string,
  data: UpdateTaskInput,
  updatedByUserId: string
) {
  // Safety net extra — garante que createdAt nunca seja sobrescrito
  const { ...safeData } = data as any
  delete safeData.createdAt
  delete safeData.projectId

  return prisma.task.update({
    where: { id, projectId }, // escopo no projeto já autorizado
    data: {
      ...safeData,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      updatedByUserId,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  })
}

export async function deleteTask(prisma: PrismaClient, id: string, projectId: string) {
  const { count } = await prisma.task.deleteMany({ where: { id, projectId } })
  if (count === 0) {
    throw Object.assign(new Error('Tarefa não encontrada'), { statusCode: 404 })
  }
}
