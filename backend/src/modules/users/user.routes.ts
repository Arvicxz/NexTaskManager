import { FastifyInstance } from 'fastify'
import {
  listAllUsers,
  deleteUserHandler,
  changeRoleHandler,
  revokeSessionsHandler,
  listResetRequestsHandler,
  createResetLinkHandler,
  disableUserHandler,
  enableUserHandler,
} from './user.controller.js'

import { limitBy, limits } from '../../security/rate-limit.js'

export async function userRoutes(fastify: FastifyInstance) {
  // Endpoints administrativos: limite por usuário autenticado
  fastify.addHook('preHandler', limitBy(limits.admin, 'user'))
  fastify.get('/', listAllUsers)
  fastify.delete('/:id', deleteUserHandler)
  fastify.patch('/:id/role', changeRoleHandler)
  fastify.post('/:id/revoke-sessions', revokeSessionsHandler)
  fastify.get('/reset-requests', listResetRequestsHandler)
  fastify.post('/:id/reset-link', createResetLinkHandler)
  fastify.post('/:id/disable', disableUserHandler)
  fastify.post('/:id/enable', enableUserHandler)
}
