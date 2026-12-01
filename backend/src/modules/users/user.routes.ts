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
  searchUsersHandler,
} from './user.controller.js'

import { limitBy, limits } from '../../security/rate-limit.js'

/** Rotas administrativas de /api/users (a checagem de ADMIN fica no controller). */
export async function userRoutes(fastify: FastifyInstance) {
  // Endpoints administrativos: limite por usuário autenticado
  fastify.addHook('preHandler', limitBy(limits.admin, 'user'))
  // Listagem, exclusão, role, sessões, reset de senha e ativação
  fastify.get('/', listAllUsers)
  fastify.delete('/:id', deleteUserHandler)
  fastify.patch('/:id/role', changeRoleHandler)
  fastify.post('/:id/revoke-sessions', revokeSessionsHandler)
  fastify.get('/reset-requests', listResetRequestsHandler)
  fastify.post('/:id/reset-link', createResetLinkHandler)
  fastify.post('/:id/disable', disableUserHandler)
  fastify.post('/:id/enable', enableUserHandler)
}

/**
 * Busca de usuários para gestores (ADMIN e MANAGER), em plugin próprio: o limite
 * administrativo de userRoutes (30/min) seria estourado por uma busca enquanto se digita.
 */
export async function userDirectoryRoutes(fastify: FastifyInstance) {
  // Limite próprio, mais folgado, para a busca
  fastify.addHook('preHandler', limitBy(limits.userSearch, 'user'))
  fastify.get('/search', searchUsersHandler)
}
