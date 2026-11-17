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
  }
}
