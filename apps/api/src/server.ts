// Deve ser a primeira importação — valida .env e encerra o processo se inválido
import { env } from './config/env.js'

import Fastify from 'fastify'
import corsPlugin from './plugins/cors.js'
import prismaPlugin from './plugins/prisma.js'
import redisPlugin from './plugins/redis.js'
import sessionPlugin from './plugins/session.js'
import { authenticate } from './hooks/authenticate.js'
import { authRoutes } from './modules/auth/auth.routes.js'

const fastify = Fastify({
  logger: true,
})

async function bootstrap() {
  // Ordem importa: cors → prisma → redis → session → hooks → rotas
  await fastify.register(corsPlugin)
  await fastify.register(prismaPlugin)
  await fastify.register(redisPlugin)
  await fastify.register(sessionPlugin)

  // Hook global de autenticação — protege todas as rotas exceto /api/auth/* e /health
  fastify.addHook('onRequest', authenticate)

  // Rota de health check
  fastify.get('/health', async () => ({ status: 'ok' }))

  // Módulo de autenticação
  await fastify.register(authRoutes, { prefix: '/api/auth' })

  // TODO: registrar demais módulos aqui (users, projects, sprints, tasks, comments)

  await fastify.listen({ port: env.PORT, host: '0.0.0.0' })
}

bootstrap().catch((err) => {
  fastify.log.error(err)
  process.exit(1)
})
