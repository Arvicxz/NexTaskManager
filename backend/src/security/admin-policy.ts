import type { PrismaClient, Role } from '@prisma/client'
import { HttpError } from '../authorization/access.js'

/**
 * Política de contas administrativas:
 * - ADMIN nunca nasce no cadastro (sempre MEMBER); só por promoção feita por outro ADMIN,
 *   com reautenticação (senha) e auditoria;
 * - ninguém altera a própria role nem desativa/apaga a si mesmo;
 * - conta de emergência (isEmergency, definida só no banco) é intocável pela API;
 * - o sistema nunca fica sem ao menos um ADMIN ativo;
 * - desativação (disabledAt) em vez de exclusão preserva o histórico.
 */
// Dados mínimos do usuário-alvo usados pelas checagens
export type PolicyTarget = { id: string; role: Role; isEmergency: boolean; disabledAt: Date | null }

/** Busca só os campos da política para o usuário-alvo. */
export async function loadTarget(prisma: PrismaClient, id: string): Promise<PolicyTarget | null> {
  return prisma.user.findUnique({ where: { id }, select: { id: true, role: true, isEmergency: true, disabledAt: true } })
}

/** Bloqueia qualquer alteração na conta de emergência. */
export function assertNotEmergency(target: PolicyTarget) {
  if (target.isEmergency) throw new HttpError(403, 'Conta de emergência protegida: só pode ser alterada diretamente no banco')
}

/** Garante que remover/rebaixar/desativar `target` não zera os ADMINs ativos. */
export async function assertNotLastAdmin(prisma: PrismaClient, target: PolicyTarget) {
  // Só importa se o alvo for um ADMIN ativo
  if (target.role !== 'ADMIN' || target.disabledAt) return
  // Conta os outros ADMINs ativos
  const others = await prisma.user.count({
    where: { role: 'ADMIN', disabledAt: null, id: { not: target.id } },
  })
  // Nenhum outro ADMIN ativo: recusa a operação
  if (others === 0) throw new HttpError(409, 'Operação recusada: é o último ADMIN ativo')
}
