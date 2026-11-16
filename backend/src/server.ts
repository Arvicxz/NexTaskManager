// Deve ser a primeira importação — valida .env e encerra o processo se inválido
import { env } from './config/env.js'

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

  // Módulo de projetos
  await fastify.register(projectRoutes, { prefix: '/api/projects' })

  // Módulo de usuários
  await fastify.register(userRoutes, { prefix: '/api/users' })

  // Módulo de sprints
  await fastify.register(sprintRoutes, { prefix: '/api/sprints' })

  // Módulo de tarefas
  await fastify.register(taskRoutes, { prefix: '/api/tasks' })

  // Módulo de comentários — registrado sob /api/tasks/:id/comments
  await fastify.register(commentRoutes, { prefix: '/api/tasks' })

  await fastify.listen({ port: env.PORT, host: '0.0.0.0' })
}

bootstrap().catch((err) => {
  fastify.log.error(err)
  process.exit(1)
})
