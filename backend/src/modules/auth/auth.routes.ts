import { FastifyInstance } from 'fastify'
import { register, login, logout, logoutAll, changePasswordHandler, me, forgotPassword, resetPasswordHandler } from './auth.controller.js'

/**
 * Módulo de rotas de autenticação.
 * Todas as rotas aqui são públicas — o hook authenticate ignora /api/auth/*.
 */
import { limitBy, limits } from '../../security/rate-limit.js'

/** Registra as rotas /api/auth/* (algumas com rate limit). */
export async function authRoutes(fastify: FastifyInstance) {
  // Registro de novo usuário
  fastify.post('/register', { preHandler: limitBy(limits.registerIp) }, register)

  // Login — cria sessão no Redis e retorna cookie HttpOnly
  fastify.post('/login', login)

  // Logout — destrói sessão no Redis
  fastify.post('/logout', { preHandler: limitBy(limits.logoutIp) }, logout)

  // Recuperação de senha: solicitação (resposta sempre genérica) e confirmação com token
  fastify.post('/forgot-password', { preHandler: limitBy(limits.passwordResetIp) }, forgotPassword)
  fastify.post('/reset-password', { preHandler: limitBy(limits.passwordResetConfirmIp) }, resetPasswordHandler)

  // Logout de todos os dispositivos (revoga todas as sessões do usuário)
  fastify.post('/logout-all', { preHandler: limitBy(limits.logoutAllUser, 'user') }, logoutAll)

  // Troca de senha do usuário logado (exige a senha atual)
  fastify.post('/change-password', { preHandler: limitBy(limits.changePasswordUser, 'user') }, changePasswordHandler)

  // Verifica sessão atual — usado pelo frontend no carregamento
  fastify.get('/me', me)
}
