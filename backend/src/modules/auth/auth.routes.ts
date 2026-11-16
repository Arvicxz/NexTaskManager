import { FastifyInstance } from 'fastify'
import { register, login, logout, me } from './auth.controller.js'

/**
 * Módulo de rotas de autenticação.
 * Todas as rotas aqui são públicas — o hook authenticate ignora /api/auth/*.
 */
export async function authRoutes(fastify: FastifyInstance) {
  // Registro de novo usuário
  fastify.post('/register', register)

  // Login — cria sessão no Redis e retorna cookie HttpOnly
  fastify.post('/login', login)

  // Logout — destrói sessão no Redis
  fastify.post('/logout', logout)

  // Verifica sessão atual — usado pelo frontend no carregamento
  fastify.get('/me', me)
}
