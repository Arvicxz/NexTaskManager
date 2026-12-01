import bcrypt from 'bcrypt'
import { PrismaClient } from '@prisma/client'
import { RegisterBody, LoginBody } from './auth.schema.js'

// Custo do bcrypt (quanto maior, mais lento para quebrar)
const BCRYPT_ROUNDS = 12

/**
 * Cria um novo usuário.
 * - Verifica se o email já existe (409 se sim)
 * - Hash da senha com bcrypt 12 rounds
 * - Role sempre MEMBER, independente do payload
 */
export async function registerUser(
  prisma: PrismaClient,
  data: RegisterBody
): Promise<{ id: string; name: string; email: string; role: string }> {
  // Regra: email deve ser único
  const existing = await prisma.user.findUnique({
    where: { email: data.email },
  })

  if (existing) {
    const err = new Error('Email já cadastrado') as Error & { statusCode: number }
    err.statusCode = 409
    throw err
  }

  // Guarda só o hash da senha
  const hashedPassword = await bcrypt.hash(data.password, BCRYPT_ROUNDS)

  // Cria o usuário e retorna só campos públicos
  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashedPassword,
      role: 'MEMBER',
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  })

  return user
}

/**
 * Valida credenciais de login.
 * - Retorna o usuário sem senha se válido
 * - Retorna null se email não existir ou senha incorreta (mensagem genérica intencional)
 */
export async function loginUser(
  prisma: PrismaClient,
  data: LoginBody
): Promise<{ id: string; name: string; email: string; role: string; sessionVersion: number } | null> {
  // Busca o usuário pelo email
  const user = await prisma.user.findUnique({
    where: { email: data.email },
  })

  // Conta desativada: mesma resposta de credenciais inválidas (não revela o estado)
  if (!user || user.disabledAt) return null

  // Compara a senha digitada com o hash salvo
  const passwordMatch = await bcrypt.compare(data.password, user.password)
  if (!passwordMatch) return null

  // Retorna os dados da sessão (sem a senha)
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion,
  }
}

/**
 * Invalida TODAS as sessões do usuário (todos os dispositivos): sessões
 * guardam a versão do momento do login e deixam de valer quando ela muda.
 * Chamar também ao alterar a role de um usuário.
 */
export async function revokeUserSessions(prisma: PrismaClient, userId: string) {
  // Incrementa a versão: sessões antigas ficam inválidas
  await prisma.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  })
}

/**
 * Troca a senha do próprio usuário. Exige a senha atual; incrementa sessionVersion
 * (derruba as demais sessões) e devolve a nova versão. Retorna null se a senha atual não confere.
 */
export async function changeUserPassword(
  prisma: PrismaClient,
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ sessionVersion: number } | null> {
  // Confere a senha atual
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } })
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) return null
  // Grava o hash da nova senha e incrementa a versão da sessão
  const hashed = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
  return prisma.user.update({
    where: { id: userId },
    data: { password: hashed, sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  })
}

/**
 * Busca um usuário pelo ID sem expor o hash da senha.
 */
export async function getUserById(
  prisma: PrismaClient,
  id: string
): Promise<{ id: string; name: string; email: string; role: string } | null> {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  })
}
