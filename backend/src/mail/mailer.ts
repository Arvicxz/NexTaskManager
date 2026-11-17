import type { FastifyBaseLogger } from 'fastify'

/**
 * Abstração de envio de email. A implementação padrão NÃO envia nada de verdade:
 * - em desenvolvimento, registra o link no log (para testar o fluxo);
 * - em produção, registra um erro até um provedor (SMTP/Resend/SES...) ser ligado.
 * Para ligar um provedor, implemente `Mailer` e passe em `buildApp({ mailer })`.
 */
export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>
}

export function createLogMailer(log: FastifyBaseLogger, isProduction: boolean): Mailer {
  return {
    async sendPasswordReset(to, resetUrl) {
      if (isProduction) {
        // O link contém o token: nunca vai para o log em produção
        log.error('Nenhum provedor de email configurado: recuperação de senha não enviada')
        return
      }
      log.info({ to, resetUrl }, '[DEV] Email de recuperação de senha')
    },
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    mailer: Mailer
  }
}
