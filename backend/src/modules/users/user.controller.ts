import { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { parsePage } from '../../common/pagination.js'
import bcrypt from 'bcrypt'
import { audit } from '../../audit/audit.js'
import { HttpError } from '../../authorization/access.js'
import { loadTarget, assertNotEmergency, assertNotLastAdmin } from '../../security/admin-policy.js'
import { getAllUsers, deleteUser, listResetRequests, searchUsers } from './user.service.js'
import {
  buildResetUrl,
  createPasswordResetTokenForUser,
} from '../auth/password-reset.service.js'

/** Limites da busca: resultados curtos (autocomplete) e termo com tamanho razoável. */
export const USER_SEARCH_MAX_TAKE = 50
const SearchQuerySchema = z.object({
  q: z.string().max(100, 'Busca deve ter no máximo 100 caracteres').optional(),
  take: z.coerce.number().int().min(1).max(USER_SEARCH_MAX_TAKE).default(20),
})

/** GET /api/users/search — diretório para montar a equipe de um projeto (ADMIN e MANAGER). */
export async function searchUsersHandler(req: FastifyRequest, reply: FastifyReply) {
  const role = req.session.user!.role
  if (role !== 'ADMIN' && role !== 'MANAGER') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const parsed = SearchQuerySchema.safeParse(req.query)
  if (!parsed.success) return reply.status(400).send({ message: parsed.error.issues[0].message })
  return reply.send(await searchUsers(req.server.prisma, parsed.data))
}

export async function listAllUsers(req: FastifyRequest, reply: FastifyReply) {
  if (req.session.user!.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  const users = await getAllUsers(req.server.prisma, page)
  return reply.send(users)
}

export async function deleteUserHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const event = { action: 'USER_DELETE', targetUserId: req.params.id } as const
  if (req.session.user!.role !== 'ADMIN') {
    await audit(req, { ...event, outcome: 'DENIED' })
    return reply.status(403).send({ message: 'Acesso negado' })
  }

  if (req.params.id === req.session.user!.id) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'self_delete' } })
    return reply.status(400).send({ message: 'Você não pode deletar sua própria conta' })
  }

  try {
    const target = await loadTarget(req.server.prisma, req.params.id)
    if (target) {
      assertNotEmergency(target)
      await assertNotLastAdmin(req.server.prisma, target)
    }
    await deleteUser(req.server.prisma, req.params.id)
    await audit(req, { ...event, outcome: 'SUCCESS' })
    return reply.status(204).send()
  } catch (err: any) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: err.message } })
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}

const ChangeRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']),
  // Reautenticação do ADMIN que executa: obrigatória ao promover alguém a ADMIN
  currentPassword: z.string().max(200).optional(),
})

/** Altera a role de um usuário (ADMIN). Revoga as sessões dele para a nova role valer já. */
export async function changeRoleHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const event = { action: 'ROLE_CHANGE', targetUserId: req.params.id } as const
  if (req.session.user!.role !== 'ADMIN') {
    await audit(req, { ...event, outcome: 'DENIED' })
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const parsed = ChangeRoleSchema.safeParse(req.body)
  if (!parsed.success) return reply.status(400).send({ message: parsed.error.issues[0].message })

  if (req.params.id === req.session.user!.id) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'self_change' } })
    return reply.status(400).send({ message: 'Você não pode alterar a sua própria role' })
  }

  const { prisma } = req.server
  const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { role: true } })
  if (!target) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'not_found' } })
    return reply.status(404).send({ message: 'Usuário não encontrado' })
  }

  const fullTarget = (await loadTarget(prisma, req.params.id))!
  try {
    assertNotEmergency(fullTarget)
    if (fullTarget.disabledAt) throw new HttpError(409, 'Usuário desativado: reative antes de alterar a role')
    if (parsed.data.role !== 'ADMIN') await assertNotLastAdmin(prisma, fullTarget)
    if (parsed.data.role === 'ADMIN' && target.role !== 'ADMIN') {
      // Criação controlada de ADMIN: exige a senha de quem promove
      const actor = await prisma.user.findUnique({ where: { id: req.session.user!.id }, select: { password: true } })
      const ok = !!parsed.data.currentPassword && !!actor && (await bcrypt.compare(parsed.data.currentPassword, actor.password))
      if (!ok) throw new HttpError(403, 'Confirme sua senha para promover a ADMIN')
    }
  } catch (err) {
    if (!(err instanceof HttpError)) throw err
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: err.message, to: parsed.data.role } })
    return reply.status(err.statusCode).send({ message: err.message })
  }

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data: { role: parsed.data.role, sessionVersion: { increment: 1 } },
    select: { id: true, name: true, email: true, role: true },
  })
  await audit(req, { ...event, outcome: 'SUCCESS', metadata: { from: target.role, to: updated.role } })
  await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', targetUserId: updated.id, metadata: { reason: 'role_change' } })
  return reply.send(updated)
}

export async function listResetRequestsHandler(req: FastifyRequest, reply: FastifyReply) {
  if (req.session.user!.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  return reply.send(await listResetRequests(req.server.prisma, page))
}

/**
 * Reset assistido: gera um link de redefinição de uso único (30 min) para o usuário.
 * O link só é devolvido nesta resposta (no banco fica apenas o hash) e deve ser
 * entregue ao usuário por um canal seguro, fora do sistema.
 */
export async function createResetLinkHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const admin = req.session.user!
  const event = { action: 'PASSWORD_RESET_LINK', targetUserId: req.params.id } as const
  if (admin.role !== 'ADMIN') {
    await audit(req, { ...event, outcome: 'DENIED' })
    return reply.status(403).send({ message: 'Acesso negado' })
  }

  const { prisma } = req.server
  const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, disabledAt: true } })
  if (!target || target.disabledAt) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: target ? 'disabled' : 'not_found' } })
    return reply.status(404).send({ message: 'Usuário não encontrado' })
  }

  const { token, expiresAt } = await createPasswordResetTokenForUser(prisma, target.id)
  await prisma.passwordResetRequest.deleteMany({ where: { userId: target.id } }) // pedido atendido

  // Auditoria: quem gerou e para quem (nunca o token)
  await audit(req, { ...event, outcome: 'SUCCESS' })
  return reply.send({ url: buildResetUrl(token), expiresAt })
}

/** Revogação global: encerra todas as sessões de um usuário (ex.: conta comprometida). */
export async function revokeSessionsHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const event = { action: 'SESSIONS_REVOKED', targetUserId: req.params.id } as const
  if (req.session.user!.role !== 'ADMIN') {
    await audit(req, { ...event, outcome: 'DENIED' })
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const { count } = await req.server.prisma.user.updateMany({
    where: { id: req.params.id },
    data: { sessionVersion: { increment: 1 } },
  })
  if (count === 0) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'not_found' } })
    return reply.status(404).send({ message: 'Usuário não encontrado' })
  }
  await audit(req, { ...event, outcome: 'SUCCESS', metadata: { reason: 'admin_revoke' } })
  return reply.status(204).send()
}

/** Desativa (active=false) ou reativa um usuário sem apagar histórico; desativar derruba as sessões. */
function setActiveHandler(active: boolean) {
  return async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const event = { action: active ? 'USER_ENABLE' : 'USER_DISABLE', targetUserId: req.params.id } as const
    if (req.session.user!.role !== 'ADMIN') {
      await audit(req, { ...event, outcome: 'DENIED' })
      return reply.status(403).send({ message: 'Acesso negado' })
    }
    if (req.params.id === req.session.user!.id) {
      await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'self_change' } })
      return reply.status(400).send({ message: 'Você não pode desativar a sua própria conta' })
    }
    const { prisma } = req.server
    const target = await loadTarget(prisma, req.params.id)
    if (!target) {
      await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'not_found' } })
      return reply.status(404).send({ message: 'Usuário não encontrado' })
    }
    try {
      assertNotEmergency(target)
      if (!active) await assertNotLastAdmin(prisma, target)
    } catch (err) {
      if (!(err instanceof HttpError)) throw err
      await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: err.message } })
      return reply.status(err.statusCode).send({ message: err.message })
    }
    await prisma.user.update({
      where: { id: target.id },
      data: { disabledAt: active ? null : new Date(), sessionVersion: { increment: 1 } },
    })
    if (!active) await prisma.passwordResetRequest.deleteMany({ where: { userId: target.id } })
    await audit(req, { ...event, outcome: 'SUCCESS' })
    return reply.status(204).send()
  }
}
export const disableUserHandler = setActiveHandler(false)
export const enableUserHandler = setActiveHandler(true)
