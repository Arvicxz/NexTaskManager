/**
 * Envio de email (opcional). Sem RESEND_API_KEY não há mailer (`null`) e a
 * recuperação de senha segue só pelo fluxo assistido por ADMIN
 * (ver users: POST /api/users/:id/reset-link).
 * Para outro provedor, implemente `Mailer` e passe em `buildApp({ mailer })`.
 */
export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>
}

declare module 'fastify' {
  interface FastifyInstance {
    mailer: Mailer | null
    breachChecker: (password: string) => Promise<boolean>
  }
}
