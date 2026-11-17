import '@fastify/session'

declare module '@fastify/session' {
  interface FastifySessionObject {
    user?: {
      id: string
      name: string
      email: string
      role: 'ADMIN' | 'MANAGER' | 'MEMBER'
    }
    sessionVersion?: number
    createdAt?: number // login (ms) — expiração absoluta
    lastSeen?: number // último uso (ms) — expiração por inatividade
    uaHash?: string // impressão digital do navegador — detecção de sessão roubada
    ip?: string
  }
}
