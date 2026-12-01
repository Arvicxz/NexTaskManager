import { createHash } from 'node:crypto'
import { z } from 'zod'

/**
 * Política de senha (NIST SP 800-63B): comprimento em vez de regras de composição.
 * - mínimo 8 caracteres (frases longas são bem-vindas); sem exigir maiúscula/número/símbolo;
 * - máximo 72 BYTES: o bcrypt ignora silenciosamente o que passar disso;
 * - bloqueia senhas comuns, sequências/repetições e senhas derivadas de nome/email;
 * - opcionalmente recusa senhas vazadas (Have I Been Pwned, k-anonymity).
 */
// Limites de tamanho da senha
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_BYTES = 72

// Palavras-base muito comuns (EN/PT). A checagem ignora caixa, acentos, leetspeak e sufixos/prefixos não alfabéticos.
const COMMON_BASES = new Set(
  (
    'password passwd senha senhas qwerty qwertyuiop asdfgh asdfghjkl zxcvbn zxcvbnm letmein welcome ' +
    'admin administrator administrador root master login iloveyou ilovejesus princess sunshine dragon monkey ' +
    'football futebol flamengo corinthians palmeiras santos gremio cruzeiro brasil brazil brasileiro abc abcdef ' +
    'abcdefgh trustno changeme mudar secret segredo superman batman starwars pokemon charlie shadow ' +
    'michael jordan hunter ranger summer winter spring autumn freedom whatever computer internet google nextask ' +
    'teste test testing testtest default guest user usuario mypassword minhasenha meusegredo amorzinho meuamor ' +
    'bemvindo bemvinda qazwsx'
  ).split(' '),
)

// Troca de leetspeak para letras (ex.: "4" → "a")
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }

/** Variações normalizadas de uma senha para comparar com a lista de comuns. */
function forms(pw: string): string[] {
  // Minúsculas e sem acentos
  const lower = pw.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  const trimmed = lower.replace(/^[^a-z]+|[^a-z]+$/g, '') // "senha2024!!" → "senha"
  // Converte leetspeak e remove o que não for letra
  const unleet = (s: string) => s.replace(/[013457@$!]/g, (c) => LEET[c]).replace(/[^a-z]/g, '')
  // Devolve todas as variações não vazias
  return [lower, trimmed, unleet(lower), unleet(trimmed)].filter(Boolean)
}

// Sequências de alfabeto, números e teclado
const SEQUENCES = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiopasdfghjklzxcvbnm']

/** Repetições e sequências que não valem como senha mesmo com 8+ caracteres. */
function isTrivialPattern(pw: string): boolean {
  // Poucos caracteres distintos = repetição
  const s = pw.toLowerCase()
  if (new Set(s).size <= 3) return true // aaaaaaaaaaaa, 121212121212
  // Contém um trecho longo (8+) de sequência/teclado, crescente ou decrescente, e quase nada além disso
  return SEQUENCES.some((seq) => {
    for (const ref of [seq, [...seq].reverse().join('')]) {
      for (let i = 0; i + 8 <= ref.length; i++) {
        let run = 8
        if (s.includes(ref.slice(i, i + run))) {
          while (i + run < ref.length && s.includes(ref.slice(i, i + run + 1))) run++
          if (s.length - run <= 4) return true
        }
      }
    }
    return false
  })
}

// Dados da conta usados para barrar senhas derivadas deles
export type PasswordContext = { email?: string; name?: string }

/** Regras locais (sem rede). Retorna a mensagem do primeiro problema ou null se aceitável. */
export function passwordProblem(pw: string, ctx: PasswordContext = {}): string | null {
  // Tamanho mínimo (em caracteres)
  if (Array.from(pw).length < PASSWORD_MIN_LENGTH) return `Senha deve ter no mínimo ${PASSWORD_MIN_LENGTH} caracteres`
  // Tamanho máximo (em bytes, limite do bcrypt)
  if (Buffer.byteLength(pw, 'utf8') > PASSWORD_MAX_BYTES) return `Senha deve ter no máximo ${PASSWORD_MAX_BYTES} bytes`
  // Padrões triviais e senhas comuns
  if (isTrivialPattern(pw)) return 'Senha muito previsível (sequência ou repetição)'
  if (forms(pw).some((f) => COMMON_BASES.has(f))) return 'Senha muito comum. Escolha uma frase mais única'

  // Derivada de dados da própria conta
  const lower = pw.toLowerCase()
  // Partes do email e do nome com 4+ caracteres
  const tokens = [ctx.email?.split('@')[0], ...(ctx.name?.split(/\s+/) ?? [])]
    .map((t) => t?.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter((t): t is string => !!t && t.length >= 4)
  if (tokens.some((t) => lower.includes(t))) return 'A senha não deve conter seu nome ou email'
  return null
}

/** Verificador de vazamentos: true = a senha aparece em vazamentos conhecidos. */
export type BreachChecker = (password: string) => Promise<boolean>

/**
 * Have I Been Pwned (range API): só os 5 primeiros caracteres do SHA-1 saem do servidor,
 * a senha nunca. Fail-open: indisponibilidade do serviço não impede o cadastro.
 */
export function createHibpChecker(
  opts: { timeoutMs?: number; fetchImpl?: typeof fetch; onError?: (e: unknown) => void } = {},
): BreachChecker {
  const { timeoutMs = 2000, fetchImpl = fetch, onError } = opts
  return async (password) => {
    // Hash SHA-1: só o prefixo vai para a API
    const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase()
    const prefix = sha1.slice(0, 5)
    const suffix = sha1.slice(5)
    try {
      // Consulta a faixa do prefixo (com padding anti-análise)
      const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
        headers: { 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) throw new Error(`HIBP ${res.status}`)
      const body = await res.text()
      // Procura o sufixo do hash na resposta
      return body.split('\n').some((line) => {
        const [hash, count] = line.trim().split(':')
        return hash === suffix && Number(count) > 0 // entradas de padding têm contagem 0
      })
    } catch (e) {
      // Fail-open: em erro, considera a senha não vazada
      onError?.(e)
      return false
    }
  }
}

/** Campo Zod para senha NOVA (cadastro, reset, troca). Login não usa: senhas antigas continuam entrando. */
export const newPasswordField = z.string().superRefine((pw, ctx) => {
  // Só as regras que independem de contexto; nome/email e vazamento são checados no handler
  const problem = passwordProblem(pw)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})
