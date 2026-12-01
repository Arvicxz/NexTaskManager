import { describe, expect, it, vi } from 'vitest'
import { createResendMailer } from '../mail/resend.mailer.js'

// Configuração base do mailer usada nos testes
const base = { apiKey: 're_test_key', from: 'NexTask <no-reply@exemplo.com>' }

// Testa o envio do e-mail de redefinição de senha via Resend
describe('Resend mailer', () => {
  // Garante que a chamada à API leva os dados certos
  it('chama a API do Resend com auth, remetente, destinatário e o link', async () => {
    // Prepara: fetch falso que responde 200
    const fetchImpl = vi.fn(async () => new Response('{"id":"1"}', { status: 200 }))
    // Executa: envia o e-mail de redefinição
    await createResendMailer({ ...base, fetchImpl }).sendPasswordReset(
      'u@t.com',
      'https://app.com/reset-password?token=abc&x=1',
    )

    // Verifica: URL da API e cabeçalho de autenticação
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test_key')
    // Verifica: remetente, destinatário e link no corpo
    const body = JSON.parse(init.body as string)
    expect(body.from).toBe(base.from)
    expect(body.to).toEqual(['u@t.com'])
    expect(body.text).toContain('https://app.com/reset-password?token=abc&x=1')
    expect(body.html).toContain('token=abc&amp;x=1') // escapado no HTML
  })

  // Garante que a recusa vira erro com o status e sem expor o token
  it('lança erro com o status quando o Resend recusa, sem vazar o token', async () => {
    // Prepara: fetch falso que responde 403
    const fetchImpl = vi.fn(async () => new Response('{"message":"domain not verified"}', { status: 403 }))
    // Executa: tenta enviar com um token secreto no link
    const p = createResendMailer({ ...base, fetchImpl }).sendPasswordReset('u@t.com', 'https://a/x?token=SEGREDO')
    // Verifica: o erro cita HTTP 403 e não contém o token
    await expect(p).rejects.toThrow(/HTTP 403/)
    await expect(p).rejects.not.toThrow(/SEGREDO/)
  })
})
