import Fastify from 'fastify'
import corsPlugin from './plugins/cors.js'
import prismaPlugin from './plugins/prisma.js'
import redisPlugin from './plugins/redis.js'
import sessionPlugin from './plugins/session.js'
import { authenticate } from './hooks/authenticate.js'
import { authRoutes } from './modules/auth/auth.routes.js'
import { projectRoutes } from './modules/projects/project.routes.js'
import { userRoutes } from './modules/users/user.routes.js'
import { sprintRoutes } from './modules/sprints/sprint.routes.js'
import { taskRoutes } from './modules/tasks/task.routes.js'
import { commentRoutes } from './modules/comments/comment.routes.js'

/**
 * Factory do app Fastify: registra plugins e rotas, mas não chama listen().
 * Usada pelo server.ts (produção/dev) e pelos testes de integração.
 */
export async function buildApp(opts: { logger?: boolean } = {}) {
  const fastify = Fastify({ logger: opts.logger ?? true })

  // Ordem importa: cors → prisma → redis → session → hooks → rotas
  await fastify.register(corsPlugin)
  await fastify.register(prismaPlugin)
  await fastify.register(redisPlugin)
  await fastify.register(sessionPlugin)

  // Hook global de autenticação — protege todas as rotas exceto /api/auth/* e /health
  fastify.addHook('onRequest', authenticate)

  fastify.get('/health', async () => ({ status: 'ok' }))

  await fastify.register(authRoutes, { prefix: '/api/auth' })
  await fastify.register(projectRoutes, { prefix: '/api/projects' })
  await fastify.register(userRoutes, { prefix: '/api/users' })
  await fastify.register(sprintRoutes, { prefix: '/api/sprints' })
  await fastify.register(taskRoutes, { prefix: '/api/tasks' })
  // Comentários ficam sob /api/tasks/:id/comments
  await fastify.register(commentRoutes, { prefix: '/api/tasks' })

  return fastify
}
