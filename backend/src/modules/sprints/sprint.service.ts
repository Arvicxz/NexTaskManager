import { PrismaClient } from '@prisma/client'
import { CreateSprintInput, UpdateSprintInput } from './sprint.schema.js'

/** Erro de conflito de regra de negócio (HTTP 409). */
export class ConflictError extends Error {
  statusCode = 409
  constructor(message: string) {
    super(message)
    this.name = 'ConflictError'
  }
}

/** Lista as sprints do projeto, das mais novas para as mais antigas. */
export async function getSprintsByProject(prisma: PrismaClient, projectId: string, p: { skip: number; take: number }) {
  return prisma.sprint.findMany({
    where: { projectId },
    ...p,
    orderBy: { createdAt: 'desc' },
  })
}

/** Cria uma sprint nova (sempre com status PLANNED). */
export async function createSprint(
  prisma: PrismaClient,
  data: CreateSprintInput,
  userId: string
) {
  // Salva a sprint convertendo as datas para Date
  return prisma.sprint.create({
    data: {
      name: data.name,
      projectId: data.projectId,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate ? new Date(data.endDate) : undefined,
      status: 'PLANNED', // sempre PLANNED — nunca aceita status do cliente
      userId,
    },
  })
}

/** Atualiza dados e status de uma sprint. */
export async function updateSprint(
  prisma: PrismaClient,
  id: string,
  data: UpdateSprintInput
) {
  // Regra: só pode haver uma sprint IN_PROGRESS por projeto
  if (data.status === 'IN_PROGRESS') {
    // Busca a sprint para saber o projeto dela
    const sprint = await prisma.sprint.findUnique({ where: { id } })
    if (!sprint) throw Object.assign(new Error('Sprint não encontrada'), { statusCode: 404 })

    // Procura outra sprint já em andamento no mesmo projeto
    const existing = await prisma.sprint.findFirst({
      where: {
        projectId: sprint.projectId,
        status: 'IN_PROGRESS',
        NOT: { id },
      },
    })
    if (existing) {
      throw new ConflictError('Já existe uma sprint em andamento neste projeto')
    }
  }

  // Salva as alterações (campos ausentes não mudam)
  return prisma.sprint.update({
    where: { id },
    data: {
      name: data.name,
      status: data.status,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate ? new Date(data.endDate) : undefined,
    },
  })
}

/** Exclui a sprint pelo ID. */
export async function deleteSprint(prisma: PrismaClient, id: string) {
  return prisma.sprint.delete({ where: { id } })
}
