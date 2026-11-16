import { FastifyRequest, FastifyReply } from 'fastify'

/**
 * Hook onRequest global que protege todas as rotas exceto /api/auth/*.
 * Registrado em server.ts antes das rotas.
 */
export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  // Rotas de auth são públicas — deixa passar
  if (req.routeOptions.url?.startsWith('/api/auth')) return

  // Rota de health check também é pública
  if (req.routeOptions.url === '/health') return

  if (!req.session.user) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
}
