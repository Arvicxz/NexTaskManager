import { FastifyRequest, FastifyReply } from 'fastify'
import { enforceSessionPolicy } from '../security/session-policy.js'

/**
 * Revalida a sessão contra o banco (1 consulta por PK):
 * - usuário removido ou sessionVersion diferente → sessão destruída, retorna false;
 * - role mudou → atualiza a role na sessão com o valor atual do banco.
 * Assim a role guardada na sessão (24h) nunca é a fonte da verdade.
 */
export async function refreshSessionUser(req: FastifyRequest): Promise<boolean> {
  const sessionUser = req.session.user
  if (!sessionUser) return false

  const current = await req.server.prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { name: true, email: true, role: true, sessionVersion: true, disabledAt: true },
  })

  if (!current || current.disabledAt || current.sessionVersion !== req.session.sessionVersion) {
    await req.session.destroy()
    return false
  }

  if (!(await enforceSessionPolicy(req))) return false

  if (
    current.role !== sessionUser.role ||
    current.name !== sessionUser.name ||
    current.email !== sessionUser.email
  ) {
    req.session.user = { ...sessionUser, name: current.name, email: current.email, role: current.role }
  }
  return true
}

/**
 * Hook onRequest global que protege todas as rotas exceto /api/auth/*.
 * Registrado em server.ts antes das rotas.
 */
export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  // Rotas de auth são públicas — deixa passar
  if (req.routeOptions.url?.startsWith('/api/auth')) return

  // Rota de health check também é pública
  if (req.routeOptions.url === '/health') return

  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
}
