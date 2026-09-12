import { FastifyRequest, FastifyReply } from 'fastify'
import { getAllUsers } from './user.service.js'

export async function listAllUsers(req: FastifyRequest, reply: FastifyReply) {
  const users = await getAllUsers(req.server.prisma)
  return reply.send(users)
}
