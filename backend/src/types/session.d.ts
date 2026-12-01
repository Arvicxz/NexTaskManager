import '@fastify/session'

// Campos extras guardados na sessão
declare module '@fastify/session' {
  interface FastifySessionObject {
    // Usuário logado
    user?: {
      id: string
      name: string
      email: string
      role: 'ADMIN' | 'MANAGER' | 'MEMBER'
    }
    // Versão para revogar todas as sessões do usuário
    sessionVersion?: number
    createdAt?: number // login (ms) — expiração absoluta
    lastSeen?: number // último uso (ms) — expiração por inatividade
    uaHash?: string // impressão digital do navegador — detecção de sessão roubada
    // IP do último acesso (só para registro)
    ip?: string
  }
}
