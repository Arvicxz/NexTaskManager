import { PrismaClient } from '@prisma/client'

// Erro 404 padrão para tarefa inexistente
function taskNotFound() {
  return Object.assign(new Error('Tarefa não encontrada'), { statusCode: 404 })
}

/** Lista os comentários da tarefa, do mais antigo ao mais novo. */
export async function getCommentsByTask(prisma: PrismaClient, taskId: string, p: { skip: number; take: number }) {
  // Garante que a tarefa existe
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw taskNotFound()

  // Busca os comentários com o nome do autor
  return prisma.comment.findMany({
    where: { taskId },
    ...p,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      author: { select: { id: true, name: true } },
    },
  })
}

/** Cria um comentário e retorna com os dados do autor. */
export async function createComment(
  prisma: PrismaClient,
  taskId: string,
  text: string,
  userId: string
) {
  // Garante que a tarefa existe
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw taskNotFound()

  // Salva o comentário e inclui id e nome do autor
  return prisma.comment.create({
    data: { taskId, text, userId },
    include: {
      author: { select: { id: true, name: true } },
    },
  })
}
