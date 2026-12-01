import type { Mailer } from './mailer.js'

/** Opções do mailer do Resend. */
type ResendOptions = {
  apiKey: string
  /** Remetente, ex.: "NexTask <no-reply@seudominio.com>" (domínio verificado no Resend) */
  from: string
  /** Injetável para testes */
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

// Escapa caracteres especiais para inserir texto com segurança no HTML
const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Envia emails pela API HTTP do Resend (sem dependência extra). Lança erro se a API recusar. */
export function createResendMailer(opts: ResendOptions): Mailer {
  // Usa o fetch injetado (testes) ou o fetch global
  const doFetch = opts.fetchImpl ?? fetch

  return {
    // Monta e envia o email de redefinição de senha
    async sendPasswordReset(to, resetUrl) {
      // Escapa a URL antes de colocar no HTML
      const safeUrl = escapeHtml(resetUrl)
      // Chama a API do Resend com timeout (padrão 10s)
      const res = await doFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          'Content-Type': 'application/json',
        },
        // Conteúdo do email: versão texto e versão HTML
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

      // API recusou: lança erro com o status
      if (!res.ok) {
        // Não inclui o corpo do pedido (contém o token); só status e resposta do Resend
        const detail = await res.text().catch(() => '')
        throw new Error(`Resend recusou o envio (HTTP ${res.status}): ${detail.slice(0, 200)}`)
      }
    },
  }
}
