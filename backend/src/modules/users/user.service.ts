import { PrismaClient } from '@prisma/client'

/**
 * Retorna todos os usuários sem expor o hash da senha.
 * Usado pela UsersPage de administração (só ADMIN). A escolha de membros
 * de projeto usa searchUsers (GET /api/users/search).
 */
export async function getAllUsers(prisma: PrismaClient, p: { skip: number; take: number }) {
  return prisma.user.findMany({
    ...p,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      disabledAt: true,
      isEmergency: true,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })
}

/** Exclui um usuário; 404 se não existir. */
export async function deleteUser(prisma: PrismaClient, id: string) {
  // Garante que o usuário existe
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) {
    throw Object.assign(new Error('Usuário não encontrado'), { statusCode: 404 })
  }
  await prisma.user.delete({ where: { id } })
}

/** Pedidos de recuperação de senha pendentes, do mais antigo ao mais novo. */
export async function listResetRequests(prisma: PrismaClient, p: { skip: number; take: number }) {
  // Busca os pedidos com dados básicos do usuário
  const rows = await prisma.passwordResetRequest.findMany({
    ...p,
    orderBy: { createdAt: 'asc' },
    select: { id: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  })
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, user: r.user }))
}

/**
 * Diretório de usuários para escolher membros de projeto (ADMIN e MANAGER).
 * Expõe só o necessário para identificar a pessoa — sem papel, datas ou flags de conta —
 * e omite contas desativadas e a conta de emergência, que não devem virar membros.
 */
export async function searchUsers(prisma: PrismaClient, p: { q?: string; take: number }) {
  // Limpa espaços do termo de busca
  const q = p.q?.trim()
  return prisma.user.findMany({
    // Só contas ativas e que não são de emergência
    where: {
      disabledAt: null,
      isEmergency: false,
      // Se houver termo: filtra por nome ou email (sem diferenciar maiúsculas)
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: { id: true, name: true, email: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: p.take,
  })
}
