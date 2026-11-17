import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { PrismaClient } from '@prisma/client'

const BCRYPT_ROUNDS = 12
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000 // 30 minutos

/** Só o hash (SHA-256) do token vai para o banco; o token em claro existe apenas no link. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Gera um token de recuperação para o email, se o usuário existir.
 * - Token: 32 bytes aleatórios (256 bits), base64url
 * - Tokens anteriores ainda pendentes do usuário são descartados (um válido por vez)
 * Retorna null quando o email não existe (o chamador responde igual nos dois casos).
 */
export async function createPasswordResetToken(prisma: PrismaClient, email: string) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } })
  if (!user) return null

  const token = randomBytes(32).toString('base64url')
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    }),
  ])
  return { token, email: user.email }
}

/**
 * Troca a senha usando o token. Retorna false se o token for inválido, expirado ou já usado.
 * Tudo numa transação:
 * 1. consome o token de forma atômica (updateMany com usedAt null + não expirado → 1 uso só)
 * 2. grava a nova senha
 * 3. incrementa sessionVersion → TODAS as sessões do usuário deixam de valer
 * 4. descarta quaisquer outros tokens do usuário
 */
export async function resetPassword(prisma: PrismaClient, token: string, newPassword: string) {
  const tokenHash = hashToken(token)
  const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)

  return prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    })
    if (consumed.count !== 1) return false

    const record = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } })
    await tx.user.update({
      where: { id: record.userId },
      data: { password: hashedPassword, sessionVersion: { increment: 1 } },
    })
    await tx.passwordResetToken.deleteMany({ where: { userId: record.userId, id: { not: record.id } } })
    return true
  })
}
