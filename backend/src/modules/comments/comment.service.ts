import { PrismaClient } from '@prisma/client'

function taskNotFound() {
  return Object.assign(new Error('Tarefa não encontrada'), { statusCode: 404 })
}

export async function getCommentsByTask(prisma: PrismaClient, taskId: string, p: { skip: number; take: number }) {
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw taskNotFound()

  return prisma.comment.findMany({
    where: { taskId },
    ...p,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      author: { select: { id: true, name: true } },
    },
  })
}

export async function createComment(
  prisma: PrismaClient,
  taskId: string,
  text: string,
  userId: string
) {
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw taskNotFound()

  return prisma.comment.create({
    data: { taskId, text, userId },
    include: {
      author: { select: { id: true, name: true } },
    },
  })
}
