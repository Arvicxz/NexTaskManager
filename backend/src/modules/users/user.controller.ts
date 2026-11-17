import { FastifyRequest, FastifyReply } from 'fastify'
import { getAllUsers, deleteUser, listResetRequests } from './user.service.js'
import {
  buildResetUrl,
  createPasswordResetTokenForUser,
} from '../auth/password-reset.service.js'

export async function listAllUsers(req: FastifyRequest, reply: FastifyReply) {
  if (req.session.user!.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  const users = await getAllUsers(req.server.prisma)
  return reply.send(users)
}

export async function deleteUserHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  if (req.session.user!.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }

  if (req.params.id === req.session.user!.id) {
    return reply.status(400).send({ message: 'Você não pode deletar sua própria conta' })
  }

  try {
    await deleteUser(req.server.prisma, req.params.id)
    return reply.status(204).send()
  } catch (err: any) {
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}

export async function listResetRequestsHandler(req: FastifyRequest, reply: FastifyReply) {
  if (req.session.user!.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  return reply.send(await listResetRequests(req.server.prisma))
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
  if (admin.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }

  const { prisma } = req.server
  const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } })
  if (!target) return reply.status(404).send({ message: 'Usuário não encontrado' })

  const { token, expiresAt } = await createPasswordResetTokenForUser(prisma, target.id)
  await prisma.passwordResetRequest.deleteMany({ where: { userId: target.id } }) // pedido atendido

  // Auditoria: quem gerou e para quem (nunca o token)
  req.log.info({ adminId: admin.id, targetUserId: target.id }, 'Link de redefinição de senha gerado por ADMIN')
  return reply.send({ url: buildResetUrl(token), expiresAt })
}
