import fp from 'fastify-plugin'
import { Redis } from 'ioredis'
import { env } from '../config/env.js'

// Tipagem: fastify.redis fica disponível em toda a app
declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis
  }
}

/** Plugin que conecta o Redis e o expõe em fastify.redis. */
export default fp(async (fastify) => {
  // Cria a conexão com a URL das envs
  const redis = new Redis(env.REDIS_URL)

  // Evita "Unhandled error event" se o Redis cair; o ioredis reconecta sozinho
  redis.on('error', (err) => {
    fastify.log.error({ err }, 'Erro de conexão com o Redis')
  })

  // Disponibiliza o client na instância
  fastify.decorate('redis', redis)

  // Encerra a conexão ao desligar o servidor
  fastify.addHook('onClose', async () => {
    await redis.quit()
  })
})
