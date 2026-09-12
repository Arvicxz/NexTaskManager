import { PrismaClient } from '@prisma/client'

/**
 * Retorna todos os usuários sem expor o hash da senha.
 * Usado pelo frontend para popular o multi-select de membros no ProjectModal.
 */
export async function getAllUsers(prisma: PrismaClient) {
  return prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
    orderBy: { name: 'asc' },
  })
}
