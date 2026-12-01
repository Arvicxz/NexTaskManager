import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { PrismaClient } from '@prisma/client'
import { env } from '../../config/env.js'

// Custo do bcrypt e validade do token de redefinição
const BCRYPT_ROUNDS = 12
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000 // 30 minutos

/** Link de redefinição apontando para a tela do frontend. */
export const buildResetUrl = (token: string) =>
  `${env.CORS_ORIGINS[0]}/reset-password?token=${token}`

/** Só o hash (SHA-256) do token vai para o banco; o token em claro existe apenas no link. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Registra o pedido de recuperação ("esqueci a senha") para o ADMIN atender.
 * Idempotente: um pedido pendente por usuário. Retorna null se o email não existe
 * (o chamador responde igual nos dois casos).
 */
export async function recordResetRequest(prisma: PrismaClient, email: string) {
  // Email não cadastrado: não registra nada
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } })
  if (!user) return null
  // Cria o pedido só se ainda não existir
  await prisma.passwordResetRequest.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  })
  return user
}

/**
 * Gera um token de recuperação para o usuário.
 * - Token: 32 bytes aleatórios (256 bits), base64url; só o hash vai ao banco
 * - Tokens anteriores do usuário são descartados (um válido por vez)
 */
export async function createPasswordResetTokenForUser(prisma: PrismaClient, userId: string) {
  // Gera o token aleatório e a data de expiração
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS)
  // Apaga tokens antigos e salva o novo (só o hash)
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
    prisma.passwordResetToken.create({ data: { userId, tokenHash: hashToken(token), expiresAt } }),
  ])
  return { token, expiresAt }
}

/**
 * Troca a senha usando o token. Retorna null se o token for inválido, expirado ou já usado.
 * Tudo numa transação:
 * 1. consome o token de forma atômica (updateMany com usedAt null + não expirado → 1 uso só)
 * 2. grava a nova senha
 * 3. incrementa sessionVersion → TODAS as sessões do usuário deixam de valer
 * 4. descarta quaisquer outros tokens do usuário
 */
export async function resetPassword(prisma: PrismaClient, token: string, newPassword: string) {
  // Calcula o hash do token e da nova senha fora da transação
  const tokenHash = hashToken(token)
  const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)

  return prisma.$transaction(async (tx) => {
    // 1. Marca o token como usado se ainda for válido
    const consumed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    })
    // Nenhum token válido: falha
    if (consumed.count !== 1) return null

    // 2 e 3. Grava a nova senha e invalida as sessões
    const record = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } })
    await tx.user.update({
      where: { id: record.userId },
      data: { password: hashedPassword, sessionVersion: { increment: 1 } },
    })
    // 4. Remove outros tokens do usuário
    await tx.passwordResetToken.deleteMany({ where: { userId: record.userId, id: { not: record.id } } })
    await tx.passwordResetRequest.deleteMany({ where: { userId: record.userId } }) // pedido atendido
    return { userId: record.userId }
  })
}
