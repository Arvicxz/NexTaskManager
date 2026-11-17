import { FastifyInstance } from 'fastify'
import { listAllUsers, deleteUserHandler } from './user.controller.js'

import { limitBy, limits } from '../../security/rate-limit.js'

export async function userRoutes(fastify: FastifyInstance) {
  // Endpoints administrativos: limite por usuário autenticado
  fastify.addHook('preHandler', limitBy(limits.admin, 'user'))
  fastify.get('/', listAllUsers)
  fastify.delete('/:id', deleteUserHandler)
}
