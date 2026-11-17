import type { Mailer } from './mailer.js'

type ResendOptions = {
  apiKey: string
  /** Remetente, ex.: "NexTask <no-reply@seudominio.com>" (domínio verificado no Resend) */
  from: string
  /** Injetável para testes */
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Envia emails pela API HTTP do Resend (sem dependência extra). Lança erro se a API recusar. */
export function createResendMailer(opts: ResendOptions): Mailer {
  const doFetch = opts.fetchImpl ?? fetch

  return {
    async sendPasswordReset(to, resetUrl) {
      const safeUrl = escapeHtml(resetUrl)
      const res = await doFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: opts.from,
          to: [to],
          subject: 'Recuperação de senha — NexTask',
          text:
            `Recebemos um pedido para redefinir sua senha.\n\n` +
            `Acesse o link (válido por 30 minutos):\n${resetUrl}\n\n` +
            `Se você não fez esse pedido, ignore este email: sua senha continua a mesma.`,
          html:
            `<p>Recebemos um pedido para redefinir sua senha.</p>` +
            `<p><a href="${safeUrl}">Redefinir minha senha</a></p>` +
            `<p>O link é válido por 30 minutos.</p>` +
            `<p>Se você não fez esse pedido, ignore este email: sua senha continua a mesma.</p>`,
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
      })

      if (!res.ok) {
        // Não inclui o corpo do pedido (contém o token); só status e resposta do Resend
        const detail = await res.text().catch(() => '')
        throw new Error(`Resend recusou o envio (HTTP ${res.status}): ${detail.slice(0, 200)}`)
      }
    },
  }
}
