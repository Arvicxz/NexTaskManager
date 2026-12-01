import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createHibpChecker, passwordProblem } from '../security/password-policy.js'

// Testa as regras locais de senha
describe('passwordProblem', () => {
  // Senhas fracas no formato [motivo, senha]
  // Garante que todas são rejeitadas
  it.each([
    ['curta', 'Ab1!xyz'],
    ['7 chars', 'zebra12'],
    ['comum', 'password1234'],
    ['comum com leet/sufixo', 'P@ssw0rd2024!!'],
    ['comum em PT', 'Senha12345678'],
    ['repetição', 'aaaaaaaaaaaaaa'],
    ['sequência', '1234567890123'],
    ['teclado', 'qwertyuiop12'],
  ])('rejeita %s', (_n, pw) => expect(passwordProblem(pw)).not.toBeNull())

  // Garante que senhas longas passam sem exigir maiúscula/símbolo
  it('aceita frases longas e sem regras artificiais de composição', () => {
    expect(passwordProblem('correct horse battery staple')).toBeNull()
    expect(passwordProblem('minhacasatemtrescachorros')).toBeNull() // só minúsculas
    expect(passwordProblem('novaSenha456')).toBeNull()
  })

  // Garante que o limite é contado em bytes, não em caracteres
  it('limita em 72 BYTES (bcrypt trunca além disso)', () => {
    expect(passwordProblem('x1y2'.repeat(18))).toBeNull() // 72 bytes
    expect(passwordProblem('x1y2'.repeat(18) + 'z')).not.toBeNull() // 73 bytes
    expect(passwordProblem('ção-é-ã-'.repeat(8))).not.toBeNull() // poucos caracteres, mas >72 bytes
  })

  // Garante que a senha não pode conter dados do próprio usuário
  it('recusa senha com nome ou parte do email', () => {
    expect(passwordProblem('arthur-vitoriano-2026', { email: 'arthur.v@x.com', name: 'Arthur Vitoriano' })).not.toBeNull()
    expect(passwordProblem('zebra-lilas-montanha', { email: 'arthur.v@x.com', name: 'Arthur' })).toBeNull()
  })
})

// Testa a checagem de senha vazada (Have I Been Pwned)
describe('createHibpChecker', () => {
  // Helper: sufixo do SHA-1 da senha (sem os 5 primeiros chars)
  const suffixOf = (pw: string) => createHash('sha1').update(pw).digest('hex').toUpperCase().slice(5)
  // Helper: fetch falso que devolve o texto dado (200 ou 503)
  const respond = (text: string, ok = true) =>
    (async () => ({ ok, status: ok ? 200 : 503, text: async () => text })) as unknown as typeof fetch

  // Garante que acha a senha vazada enviando só o prefixo do hash
  it('detecta senha vazada enviando só o prefixo de 5 chars', async () => {
    // Prepara: fetch falso que guarda a URL e lista a senha como vazada
    let url = ''
    const f = (async (u: string) => {
      url = u
      return { ok: true, text: async () => `${suffixOf('hunter2hunter2')}:42\r\nABCDEF:1` }
    }) as unknown as typeof fetch
    // Executa e verifica: senha marcada como vazada
    expect(await createHibpChecker({ fetchImpl: f })('hunter2hunter2')).toBe(true)
    // Verifica: a URL termina só com o prefixo de 5 chars
    expect(url).toMatch(/\/range\/[0-9A-F]{5}$/)
  })
  // Garante que contagem 0 ou senha fora da lista não conta como vazada
  it('ignora entradas de padding (contagem 0) e senhas ausentes', async () => {
    expect(await createHibpChecker({ fetchImpl: respond(`${suffixOf('abc-def-ghi-jkl')}:0`) })('abc-def-ghi-jkl')).toBe(false)
    expect(await createHibpChecker({ fetchImpl: respond('AAAAA:3') })('abc-def-ghi-jkl')).toBe(false)
  })
  // Garante que falha de rede/HTTP não bloqueia a senha e avisa o erro
  it('fail-open em erro de rede/HTTP', async () => {
    // Prepara: contador de erros e fetch que sempre lança
    let errors = 0
    const boom = (async () => {
      throw new Error('rede')
    }) as unknown as typeof fetch
    // Executa: erro de rede e resposta 503 retornam "não vazada"
    expect(await createHibpChecker({ fetchImpl: boom, onError: () => errors++ })('x')).toBe(false)
    expect(await createHibpChecker({ fetchImpl: respond('', false), onError: () => errors++ })('x')).toBe(false)
    // Verifica: onError foi chamado nas duas falhas
    expect(errors).toBe(2)
  })
})
