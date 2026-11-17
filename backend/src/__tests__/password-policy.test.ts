import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createHibpChecker, passwordProblem } from '../security/password-policy.js'

describe('passwordProblem', () => {
  it.each([
    ['curta', 'Ab1!xyz'],
    ['11 chars', 'abcdefg1234'],
    ['comum', 'password1234'],
    ['comum com leet/sufixo', 'P@ssw0rd2024!!'],
    ['comum em PT', 'Senha12345678'],
    ['repetição', 'aaaaaaaaaaaaaa'],
    ['sequência', '1234567890123'],
    ['teclado', 'qwertyuiop12'],
  ])('rejeita %s', (_n, pw) => expect(passwordProblem(pw)).not.toBeNull())

  it('aceita frases longas e sem regras artificiais de composição', () => {
    expect(passwordProblem('correct horse battery staple')).toBeNull()
    expect(passwordProblem('minhacasatemtrescachorros')).toBeNull() // só minúsculas
    expect(passwordProblem('novaSenha456')).toBeNull()
  })

  it('limita em 72 BYTES (bcrypt trunca além disso)', () => {
    expect(passwordProblem('x1y2'.repeat(18))).toBeNull() // 72 bytes
    expect(passwordProblem('x1y2'.repeat(18) + 'z')).not.toBeNull() // 73 bytes
    expect(passwordProblem('ção-é-ã-'.repeat(8))).not.toBeNull() // poucos caracteres, mas >72 bytes
  })

  it('recusa senha com nome ou parte do email', () => {
    expect(passwordProblem('arthur-vitoriano-2026', { email: 'arthur.v@x.com', name: 'Arthur Vitoriano' })).not.toBeNull()
    expect(passwordProblem('zebra-lilas-montanha', { email: 'arthur.v@x.com', name: 'Arthur' })).toBeNull()
  })
})

describe('createHibpChecker', () => {
  const suffixOf = (pw: string) => createHash('sha1').update(pw).digest('hex').toUpperCase().slice(5)
  const respond = (text: string, ok = true) =>
    (async () => ({ ok, status: ok ? 200 : 503, text: async () => text })) as unknown as typeof fetch

  it('detecta senha vazada enviando só o prefixo de 5 chars', async () => {
    let url = ''
    const f = (async (u: string) => {
      url = u
      return { ok: true, text: async () => `${suffixOf('hunter2hunter2')}:42\r\nABCDEF:1` }
    }) as unknown as typeof fetch
    expect(await createHibpChecker({ fetchImpl: f })('hunter2hunter2')).toBe(true)
    expect(url).toMatch(/\/range\/[0-9A-F]{5}$/)
  })
  it('ignora entradas de padding (contagem 0) e senhas ausentes', async () => {
    expect(await createHibpChecker({ fetchImpl: respond(`${suffixOf('abc-def-ghi-jkl')}:0`) })('abc-def-ghi-jkl')).toBe(false)
    expect(await createHibpChecker({ fetchImpl: respond('AAAAA:3') })('abc-def-ghi-jkl')).toBe(false)
  })
  it('fail-open em erro de rede/HTTP', async () => {
    let errors = 0
    const boom = (async () => {
      throw new Error('rede')
    }) as unknown as typeof fetch
    expect(await createHibpChecker({ fetchImpl: boom, onError: () => errors++ })('x')).toBe(false)
    expect(await createHibpChecker({ fetchImpl: respond('', false), onError: () => errors++ })('x')).toBe(false)
    expect(errors).toBe(2)
  })
})
