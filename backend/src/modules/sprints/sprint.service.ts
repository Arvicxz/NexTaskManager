import { PrismaClient } from '@prisma/client'
import { CreateSprintInput, UpdateSprintInput } from './sprint.schema.js'

export class ConflictError extends Error {
  statusCode = 409
  constructor(message: string) {
    super(message)
    this.name = 'ConflictError'
  }
}

export async function getSprintsByProject(prisma: PrismaClient, projectId: string, p: { skip: number; take: number }) {
  return prisma.sprint.findMany({
    where: { projectId },
    ...p,
    orderBy: { createdAt: 'desc' },
  })
}

export async function createSprint(
  prisma: PrismaClient,
  data: CreateSprintInput,
  userId: string
) {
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

export async function updateSprint(
  prisma: PrismaClient,
  id: string,
  data: UpdateSprintInput
) {
  // Regra: só pode haver uma sprint IN_PROGRESS por projeto
  if (data.status === 'IN_PROGRESS') {
    const sprint = await prisma.sprint.findUnique({ where: { id } })
    if (!sprint) throw Object.assign(new Error('Sprint não encontrada'), { statusCode: 404 })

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

export async function deleteSprint(prisma: PrismaClient, id: string) {
  return prisma.sprint.delete({ where: { id } })
}
