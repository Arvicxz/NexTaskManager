import { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { parsePage } from '../../common/pagination.js'
import { audit } from '../../audit/audit.js'
import { getAllUsers, deleteUser, listResetRequests } from './user.service.js'
import {
  buildResetUrl,
  createPasswordResetTokenForUser,
} from '../auth/password-reset.service.js'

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
    await deleteUser(req.server.prisma, req.params.id)
    await audit(req, { ...event, outcome: 'SUCCESS' })
    return reply.status(204).send()
  } catch (err: any) {
    await audit(req, { ...event, outcome: 'FAILURE' })
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}

const ChangeRoleSchema = z.object({ role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']) })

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
  const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } })
  if (!target) {
    await audit(req, { ...event, outcome: 'FAILURE', metadata: { reason: 'not_found' } })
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
