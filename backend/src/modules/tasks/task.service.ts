import { PrismaClient } from '@prisma/client'
import { CreateTaskInput, UpdateTaskInput } from './task.schema.js'

/** Filtros aceitos na listagem de tarefas. */
interface GetTasksFilters {
  projectId: string
  sprintId?: string
  status?: string
  page?: number
  take?: number
}

/** Lista tarefas com filtros e paginação; retorna também o total. */
export async function getTasks(prisma: PrismaClient, filters: GetTasksFilters) {
  // Padrões: página 1 e 50 itens; calcula quantos pular
  const { projectId, sprintId, status, page = 1, take = 50 } = filters
  const skip = (page - 1) * take

  // Monta o filtro: projeto sempre, sprint e status se vierem
  const where = {
    projectId,
    ...(sprintId ? { sprintId } : {}),
    ...(status ? { status: status as any } : {}),
  }

  // Busca a página e o total em paralelo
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

/** Cria uma tarefa (padrões: status backlog, prioridade medium). */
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

/** Atualiza uma tarefa dentro do projeto informado. */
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

  // Salva as alterações e registra quem atualizou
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

/** Exclui a tarefa, só se ela for do projeto informado. */
export async function deleteTask(prisma: PrismaClient, id: string, projectId: string) {
  const { count } = await prisma.task.deleteMany({ where: { id, projectId } })
  // Nada apagado: tarefa não existe nesse projeto
  if (count === 0) {
    throw Object.assign(new Error('Tarefa não encontrada'), { statusCode: 404 })
  }
}
