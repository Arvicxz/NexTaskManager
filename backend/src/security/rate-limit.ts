import { createHash } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Redis } from 'ioredis'

/**
 * Rate limiting em Redis (janela fixa + bloqueio temporário).
 *
 * - Cada chave conta tentativas dentro de `windowSec`.
 * - Ao passar de `max`, a chave fica bloqueada por `blockSec` (se informado;
 *   senão, até a janela acabar).
 * - Falha do Redis NÃO derruba a API (fail-open), mas é registrada em log.
 */

// Configuração de um limite (escopo, máximo, janela e bloqueio)
export type LimitRule = {
  /** Identifica a regra nas chaves e nos logs (ex.: 'login:ip') */
  scope: string
  max: number
  windowSec: number
  /** Duração do bloqueio após estourar o limite */
  blockSec?: number
}

// Resultado: se pode seguir e quantos segundos esperar
export type LimitResult = { allowed: boolean; retryAfterSec: number }

// Prefixo das chaves no Redis
const PREFIX = 'rl'

// Script Lua atômico: checa bloqueio, conta e bloqueia se passar do máximo
// KEYS[1]=contador, KEYS[2]=bloqueio | ARGV: windowSec, max, blockSec
const CONSUME_SCRIPT = `
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then return {0, blocked} end
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
if count > tonumber(ARGV[2]) then
  local block = tonumber(ARGV[3])
  if block > 0 then
    redis.call('SET', KEYS[2], 1, 'EX', block)
    redis.call('DEL', KEYS[1])
    return {0, block * 1000}
  end
  return {0, math.max(redis.call('PTTL', KEYS[1]), 1000)}
end
return {1, 0}`

// Monta as chaves de contador e de bloqueio para a regra e identidade
const keys = (rule: LimitRule, id: string) => ({
  counter: `${PREFIX}:c:${rule.scope}:${id}`,
  block: `${PREFIX}:b:${rule.scope}:${id}`,
})

/** Identidades sensíveis (email) nunca vão em claro para chaves/logs. */
export function hashIdentity(value: string) {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 16)
}

/** Conta uma tentativa e informa se ela é permitida. */
export async function consume(redis: Redis, rule: LimitRule, id: string): Promise<LimitResult> {
  // Executa o script em uma única ida ao Redis
  const k = keys(rule, id)
  const [ok, ttlMs] = (await redis.eval(
    CONSUME_SCRIPT, 2, k.counter, k.block,
    String(rule.windowSec), String(rule.max), String(rule.blockSec ?? 0),
  )) as [number, number]
  // Converte o tempo restante de ms para segundos
  return { allowed: ok === 1, retryAfterSec: Math.ceil(ttlMs / 1000) }
}

/** Consulta o bloqueio sem contar tentativa. */
export async function peek(redis: Redis, rule: LimitRule, id: string): Promise<LimitResult> {
  const ttlMs = await redis.pttl(keys(rule, id).block)
  // Bloqueio ativo → negado com tempo restante
  return ttlMs > 0
    ? { allowed: false, retryAfterSec: Math.ceil(ttlMs / 1000) }
    : { allowed: true, retryAfterSec: 0 }
}

/** Zera contador e bloqueio (ex.: após login bem-sucedido). */
export async function reset(redis: Redis, rule: LimitRule, id: string) {
  const k = keys(rule, id)
  await redis.del(k.counter, k.block)
}

/** Envia o 429 padrão e registra a tentativa excessiva. */
export function rejectTooMany(
  req: FastifyRequest,
  reply: FastifyReply,
  rule: LimitRule,
  result: LimitResult,
  identity: string,
) {
  // Registra o abuso no log
  req.log.warn(
    { scope: rule.scope, identity, ip: req.ip, retryAfterSec: result.retryAfterSec },
    'Rate limit excedido',
  )
  // Responde 429 com o header Retry-After
  return reply
    .status(429)
    .header('Retry-After', String(result.retryAfterSec))
    .send({ message: 'Muitas tentativas. Tente novamente mais tarde.', retryAfterSec: result.retryAfterSec })
}

/**
 * Wrappers fail-open: se o Redis falhar, loga e deixa a requisição passar.
 */
export async function safeConsume(req: FastifyRequest, rule: LimitRule, id: string): Promise<LimitResult> {
  try {
    return await consume(req.server.redis, rule, id)
  } catch (err) {
    req.log.error({ err, scope: rule.scope }, 'Rate limit indisponível (fail-open)')
    return { allowed: true, retryAfterSec: 0 }
  }
}

/** Versão fail-open de peek. */
export async function safePeek(req: FastifyRequest, rule: LimitRule, id: string): Promise<LimitResult> {
  try {
    return await peek(req.server.redis, rule, id)
  } catch (err) {
    req.log.error({ err, scope: rule.scope }, 'Rate limit indisponível (fail-open)')
    return { allowed: true, retryAfterSec: 0 }
  }
}

/** Versão fail-open de reset. */
export async function safeReset(req: FastifyRequest, rule: LimitRule, id: string) {
  try {
    await reset(req.server.redis, rule, id)
  } catch (err) {
    req.log.error({ err, scope: rule.scope }, 'Falha ao zerar rate limit')
  }
}

/**
 * Cria um preHandler que limita por IP ou por usuário autenticado.
 * `by: 'user'` cai para o IP se não houver sessão.
 */
export function limitBy(rule: LimitRule, by: 'ip' | 'user' = 'ip') {
  return async function rateLimitHook(req: FastifyRequest, reply: FastifyReply) {
    // Identidade: usuário da sessão ou IP
    const id = by === 'user' && req.session.user ? `u:${req.session.user.id}` : `ip:${req.ip}`
    const result = await safeConsume(req, rule, id)
    // Passou do limite → 429
    if (!result.allowed) return rejectTooMany(req, reply, rule, result, id)
  }
}

/** Regras do sistema. Ajuste aqui os limites. */
export const limits = {
  // IP: 20 logins/15min; estourou → bloqueado 15min
  loginIp: { scope: 'login:ip', max: 20, windowSec: 900, blockSec: 900 },
  // Email: 5 FALHAS/15min; estourou → conta bloqueada 15min (mesmo trocando de IP)
  loginEmail: { scope: 'login:email', max: 5, windowSec: 900, blockSec: 900 },
  // Cadastro: 5 por IP por hora
  registerIp: { scope: 'register:ip', max: 5, windowSec: 3600, blockSec: 3600 },
  // Logout: 30 por minuto por IP (sem bloqueio extra)
  logoutIp: { scope: 'logout:ip', max: 30, windowSec: 60 },
  // Encerrar todas as sessões: 5 por hora por usuário
  logoutAllUser: { scope: 'logout-all:user', max: 5, windowSec: 3600, blockSec: 3600 },
  // Troca de senha: 10 por hora por usuário
  changePasswordUser: { scope: 'change-password:user', max: 10, windowSec: 3600, blockSec: 3600 },
  // Recuperação de senha: solicitação (IP + email) e confirmação do token (IP)
  passwordResetIp: { scope: 'pwreset:ip', max: 5, windowSec: 3600, blockSec: 3600 },
  passwordResetConfirmIp: { scope: 'pwreset-confirm:ip', max: 10, windowSec: 3600, blockSec: 3600 },
  passwordResetEmail: { scope: 'pwreset:email', max: 3, windowSec: 3600, blockSec: 3600 },
  // Rotas de admin: 30 por minuto; estourou → bloqueio de 5min
  admin: { scope: 'admin:user', max: 30, windowSec: 60, blockSec: 300 },
  // Busca de usuários (autocomplete de membros): generosa, mas limita varredura do diretório
  userSearch: { scope: 'user-search:user', max: 120, windowSec: 60, blockSec: 120 },
} satisfies Record<string, LimitRule>
