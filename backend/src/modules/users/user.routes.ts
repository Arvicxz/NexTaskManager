import { FastifyInstance } from 'fastify'
import {
  listAllUsers,
  deleteUserHandler,
  listResetRequestsHandler,
  createResetLinkHandler,
} from './user.controller.js'

import { limitBy, limits } from '../../security/rate-limit.js'

export async function userRoutes(fastify: FastifyInstance) {
  // Endpoints administrativos: limite por usuário autenticado
  fastify.addHook('preHandler', limitBy(limits.admin, 'user'))
  fastify.get('/', listAllUsers)
  fastify.delete('/:id', deleteUserHandler)
  fastify.get('/reset-requests', listResetRequestsHandler)
  fastify.post('/:id/reset-link', createResetLinkHandler)
}
