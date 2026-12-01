import fp from 'fastify-plugin'
import fastifyCookie from '@fastify/cookie'
import fastifySession from '@fastify/session'
import { env } from '../config/env.js'

// Extende a tipagem da sessão com os dados do usuário logado
declare module '@fastify/session' {
  interface FastifySessionObject {
    // Usuário logado
    user?: {
      id: string
      name: string
      email: string
      role: 'ADMIN' | 'MANAGER' | 'MEMBER'
    }
    // Versão usada para revogar sessões
    sessionVersion?: number
  }
}

/**
 * Store customizada que usa o ioredis diretamente.
 * Substitui connect-redis que era incompatível com @fastify/session.
 */
function buildRedisStore(redis: import('ioredis').Redis) {
  return {
    // Lê a sessão pelo ID (JSON no Redis)
    async get(sessionId: string, callback: (err: any, session: any) => void) {
      try {
        const data = await redis.get(`sess:${sessionId}`)
        callback(null, data ? JSON.parse(data) : null)
      } catch (err) {
        callback(err, null)
      }
    },
    // Grava a sessão com TTL igual ao maxAge do cookie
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
    // Substitui a sessão atomicamente, só se ela existir e a geração coincidir
    async compareAndSet(
      sessionId: string,
      expectedGeneration: string,
      session: any,
      callback: (err?: any) => void,
    ) {
      try {
        const ttl = session.cookie?.maxAge
          ? Math.floor(session.cookie.maxAge / 1000)
          : 86400
        // Lua: só grava se a sessão existir e a geração bater
        const script = `
          local cur = redis.call('GET', KEYS[1])
          if not cur then return 0 end
          local ok, decoded = pcall(cjson.decode, cur)
          local gen = ARGV[1]
          if ok and type(decoded) == 'table' and decoded['__fastifySessionMetadata']
            and decoded['__fastifySessionMetadata']['generation'] then
            gen = decoded['__fastifySessionMetadata']['generation']
          end
          if gen ~= ARGV[1] then return 0 end
          redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
          return 1`
        // Executa o script de forma atômica
        const ok = await redis.eval(
          script,
          1,
          `sess:${sessionId}`,
          expectedGeneration,
          JSON.stringify(session),
          String(ttl),
        )
        // Gravou → ok; senão, erro ENOENT
        if (ok === 1) return callback()
        const err: any = new Error('Session not found or generation mismatch')
        err.code = 'ENOENT'
        callback(err)
      } catch (err) {
        callback(err)
      }
    },
    // Remove a sessão do Redis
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

/** Plugin de sessão: cookie assinado + sessões guardadas no Redis. */
export default fp(async (fastify) => {
  // Cookies são pré-requisito da sessão
  await fastify.register(fastifyCookie)

  // Configura a sessão e o cookie
  await fastify.register(fastifySession, {
    secret: env.SESSION_SECRET,
    cookie: {
      // Cookie só via HTTPS em produção
      secure: env.NODE_ENV === 'production',
      // Inacessível ao JavaScript do navegador
      httpOnly: true,
      // Protege contra CSRF básico
      sameSite: 'lax',
      path: '/api', // não envia o cookie para rotas fora da API (ex.: /health)
      // domain omitido de propósito: cookie "host-only", não vaza para subdomínios
      maxAge: env.SESSION_ABSOLUTE_HOURS * 3_600_000, // teto absoluto; também define o TTL no Redis
    },
    // Sessões no Redis
    store: buildRedisStore(fastify.redis),
    // Não cria sessão para visitante sem login
    saveUninitialized: false,
  })
})
