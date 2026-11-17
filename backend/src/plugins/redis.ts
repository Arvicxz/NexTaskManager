import fp from 'fastify-plugin'
import { Redis } from 'ioredis'
import { env } from '../config/env.js'

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis
  }
}

export default fp(async (fastify) => {
  const redis = new Redis(env.REDIS_URL)

  // Evita "Unhandled error event" se o Redis cair; o ioredis reconecta sozinho
  redis.on('error', (err) => {
    fastify.log.error({ err }, 'Erro de conexão com o Redis')
  })

  fastify.decorate('redis', redis)

  fastify.addHook('onClose', async () => {
    await redis.quit()
  })
})
