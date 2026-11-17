import { describe, expect, it, vi } from 'vitest'
import { createResendMailer } from '../mail/resend.mailer.js'

const base = { apiKey: 're_test_key', from: 'NexTask <no-reply@exemplo.com>' }

describe('Resend mailer', () => {
  it('chama a API do Resend com auth, remetente, destinatário e o link', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"id":"1"}', { status: 200 }))
    await createResendMailer({ ...base, fetchImpl }).sendPasswordReset(
      'u@t.com',
      'https://app.com/reset-password?token=abc&x=1',
    )

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test_key')
    const body = JSON.parse(init.body as string)
    expect(body.from).toBe(base.from)
    expect(body.to).toEqual(['u@t.com'])
    expect(body.text).toContain('https://app.com/reset-password?token=abc&x=1')
    expect(body.html).toContain('token=abc&amp;x=1') // escapado no HTML
  })

  it('lança erro com o status quando o Resend recusa, sem vazar o token', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"message":"domain not verified"}', { status: 403 }))
    const p = createResendMailer({ ...base, fetchImpl }).sendPasswordReset('u@t.com', 'https://a/x?token=SEGREDO')
    await expect(p).rejects.toThrow(/HTTP 403/)
    await expect(p).rejects.not.toThrow(/SEGREDO/)
  })
})
