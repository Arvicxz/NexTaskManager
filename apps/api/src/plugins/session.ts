import fp from 'fastify-plugin'
import fastifyCookie from '@fastify/cookie'
import fastifySession from '@fastify/session'
import { env } from '../config/env.js'

// Extende a tipagem da sessão com os dados do usuário logado
declare module '@fastify/session' {
  interface FastifySessionObject {
    user?: {
      id: string
      name: string
      email: string
      role: 'ADMIN' | 'MANAGER' | 'MEMBER'
    }
  }
}

/**
 * Store customizada que usa o ioredis diretamente.
 * Substitui connect-redis que era incompatível com @fastify/session.
 */
function buildRedisStore(redis: import('ioredis').Redis) {
  return {
    async get(sessionId: string, callback: (err: any, session: any) => void) {
      try {
        const data = await redis.get(`sess:${sessionId}`)
        callback(null, data ? JSON.parse(data) : null)
      } catch (err) {
        callback(err, null)
      }
    },
    async set(sessionId: string, session: any, callback: (err?: any) => void) {
      try {
        const ttl = session.cookie?.maxAge
          ? Math.floor(session.cookie.maxAge / 1000)
          : 86400 // 24h em segundos
        await redis.set(`sess:${sessionId}`, JSON.stringify(session), 'EX', ttl)
        callback()
      } catch (err) {
        callback(err)
      }
    },
    async destroy(sessionId: string, callback: (err?: any) => void) {
      try {
        await redis.del(`sess:${sessionId}`)
        callback()
      } catch (err) {
        callback(err)
      }
    },
  }
}

export default fp(async (fastify) => {
  await fastify.register(fastifyCookie)

  await fastify.register(fastifySession, {
    secret: env.SESSION_SECRET,
    cookie: {
      secure: env.NODE_ENV === 'production',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 86400000, // 24h em ms
    },
    store: buildRedisStore(fastify.redis),
    saveUninitialized: false,
  })
})
