// Dependências: Fastify, plugins, config, segurança e rotas dos módulos
import Fastify from 'fastify'
import { randomUUID } from 'node:crypto'
import corsPlugin from './plugins/cors.js'
import prismaPlugin from './plugins/prisma.js'
import redisPlugin from './plugins/redis.js'
import sessionPlugin from './plugins/session.js'
import { authenticate } from './hooks/authenticate.js'
import { env } from './config/env.js'
import { parseTrustProxy } from './config/trust-proxy.js'
import type { Mailer } from './mail/mailer.js'
import { createHibpChecker, type BreachChecker } from './security/password-policy.js'
import { createResendMailer } from './mail/resend.mailer.js'
import { HttpError } from './authorization/access.js'
import { authRoutes } from './modules/auth/auth.routes.js'
import { projectRoutes } from './modules/projects/project.routes.js'
import { userRoutes, userDirectoryRoutes } from './modules/users/user.routes.js'
import { sprintRoutes } from './modules/sprints/sprint.routes.js'
import { taskRoutes } from './modules/tasks/task.routes.js'
import { commentRoutes } from './modules/comments/comment.routes.js'

/**
 * Factory do app Fastify: registra plugins e rotas, mas não chama listen().
 * Usada pelo server.ts (produção/dev) e pelos testes de integração.
 */
export async function buildApp(opts: { logger?: boolean; trustProxy?: boolean | string[]; mailer?: Mailer; breachChecker?: BreachChecker } = {}) {
  // Cria a instância do Fastify com logger, proxy confiável e ID de requisição
  const fastify = Fastify({
    logger: opts.logger ?? true,
    // req.ip (usado no rate limiting) só considera X-Forwarded-For de proxies confiáveis
    trustProxy: opts.trustProxy ?? parseTrustProxy(env.TRUST_PROXY),
    // ID de correlação: aceita x-request-id do proxy só se for seguro (evita log injection)
    requestIdHeader: false,
    // Reaproveita o x-request-id recebido se for válido; senão gera um UUID
    genReqId: (req) => {
      const incoming = req.headers['x-request-id']
      return typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID()
    },
  })

  // Devolve o ID da requisição no header da resposta
  fastify.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id)
  })

  // Produção: HTTPS obrigatório (TLS termina no proxy confiável; ver TRUST_PROXY) + HSTS
  if (env.NODE_ENV === 'production') {
    // Bloqueia HTTP puro (exceto /health) com 426
    fastify.addHook('onRequest', async (req, reply) => {
      if (req.url === '/health') return // health check do orquestrador costuma ser http interno
      if (req.protocol !== 'https') {
        return reply.status(426).send({ message: 'HTTPS obrigatório' })
      }
    })
    // Envia HSTS para o navegador usar sempre HTTPS
    fastify.addHook('onSend', async (_req, reply) => {
      reply.header('strict-transport-security', 'max-age=31536000; includeSubDomains')
    })
  }

  // Erros de autorização/negócio (HttpError) viram resposta HTTP com o status correto
  fastify.setErrorHandler((err, req, reply) => {
    // HttpError: usa o status e a mensagem definidos no erro
    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ message: err.message })
    }
    // Demais erros: loga e esconde detalhes quando for erro 5xx
    req.log.error(err)
    const status = (err as { statusCode?: number }).statusCode ?? 500
    return reply
      .status(status)
      .send({ message: status >= 500 ? 'Erro interno do servidor' : (err as Error).message })
  })

  // Email é opcional: sem chave do Resend, o reset é feito por um ADMIN (link manual)
  const defaultMailer =
    env.RESEND_API_KEY && env.NODE_ENV !== 'test'
      ? createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM })
      : null
  fastify.decorate('mailer', opts.mailer ?? defaultMailer)

  // Verificação de senhas vazadas: só liga em runtime real (testes injetam o próprio verificador)
  const defaultBreachChecker: BreachChecker =
    env.PASSWORD_BREACH_CHECK === 'true' && env.NODE_ENV !== 'test'
      ? createHibpChecker({ onError: (err) => fastify.log.warn({ err }, 'Falha ao consultar serviço de senhas vazadas') })
      : async () => false
  fastify.decorate('breachChecker', opts.breachChecker ?? defaultBreachChecker)

  // Ordem importa: cors → prisma → redis → session → hooks → rotas
  await fastify.register(corsPlugin)
  await fastify.register(prismaPlugin)
  await fastify.register(redisPlugin)
  await fastify.register(sessionPlugin)

  // Hook global de autenticação — protege todas as rotas exceto /api/auth/* e /health
  fastify.addHook('onRequest', authenticate)
// Rota pública de health check

  fastify.get('/health', async () => ({ status: 'ok' }))

  // Rotas dos módulos, cada uma com seu prefixo
  await fastify.register(authRoutes, { prefix: '/api/auth' })
  await fastify.register(projectRoutes, { prefix: '/api/projects' })
  await fastify.register(userRoutes, { prefix: '/api/users' })
  await fastify.register(userDirectoryRoutes, { prefix: '/api/users' })
  await fastify.register(sprintRoutes, { prefix: '/api/sprints' })
  await fastify.register(taskRoutes, { prefix: '/api/tasks' })
  // Comentários ficam sob /api/tasks/:id/comments
  await fastify.register(commentRoutes, { prefix: '/api/tasks' })

  return fastify
}
