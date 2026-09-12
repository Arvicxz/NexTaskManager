import fp from 'fastify-plugin'
import fastifyCookie from '@fastify/cookie'
import fastifySession from '@fastify/session'
import { RedisStore } from 'connect-redis'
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
    store: new RedisStore({ client: fastify.redis }),
    saveUninitialized: false,
  })
})
