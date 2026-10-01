import { FastifyRequest, FastifyReply } from 'fastify'
import { getAllUsers, deleteUser } from './user.service.js'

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
