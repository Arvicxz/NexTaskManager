import { createHash } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { env } from '../config/env.js'
import { audit } from '../audit/audit.js'

/**
 * Política de sessão:
 * - rotação: o ID da sessão é recriado no login (anti session fixation); o cookie
 *   anterior deixa de existir no Redis e não pode ser reutilizado;
 * - expiração absoluta (desde o login) e por inatividade (desde o último uso);
 * - impressão digital (User-Agent): divergência = possível roubo → sessão revogada;
 * - mudança de IP é só registrada (redes móveis trocam de IP legitimamente).
 */
// Tempos da política (em ms)
const IDLE_MS = env.SESSION_IDLE_MINUTES * 60_000
export const SESSION_ABSOLUTE_MS = env.SESSION_ABSOLUTE_HOURS * 3_600_000
const TOUCH_INTERVAL_MS = 30_000 // evita gravar a sessão em toda requisição

// Hash curto do User-Agent: impressão digital do navegador
const uaHash = (req: FastifyRequest) =>
  createHash('sha256').update(String(req.headers['user-agent'] ?? '')).digest('hex').slice(0, 16)

// Dados do usuário guardados na sessão
type LoginUser = { id: string; name: string; email: string; role: 'ADMIN' | 'MANAGER' | 'MEMBER' }

/** Cria a sessão autenticada com um NOVO ID, descartando a anterior. */
export async function startSession(req: FastifyRequest, user: LoginUser, sessionVersion: number) {
  // Novo ID de sessão (anti session fixation)
  await req.session.regenerate()
  const now = Date.now()
  // Grava usuário, versão, horários e impressão digital
  req.session.user = user
  req.session.sessionVersion = sessionVersion
  req.session.createdAt = now
  req.session.lastSeen = now
  req.session.uaHash = uaHash(req)
  req.session.ip = req.ip
  // Cookie expira junto com o teto absoluto
  req.session.cookie.maxAge = SESSION_ABSOLUTE_MS
}

/** Valida limites de tempo e a impressão digital; atualiza lastSeen. Destrói a sessão se inválida. */
export async function enforceSessionPolicy(req: FastifyRequest): Promise<boolean> {
  const s = req.session
  const now = Date.now()

  // Descobre se a sessão deve ser encerrada e por quê
  let reason: string | null = null
  if (!s.createdAt || !s.lastSeen || !s.uaHash) reason = 'legacy' // sessão anterior a esta política
  else if (now - s.createdAt > SESSION_ABSOLUTE_MS) reason = 'absolute_timeout'
  else if (now - s.lastSeen > IDLE_MS) reason = 'idle_timeout'
  else if (s.uaHash !== uaHash(req)) reason = 'fingerprint_mismatch'

  // Sessão inválida: audita, revoga se suspeita e destrói
  if (reason) {
    const suspicious = reason === 'fingerprint_mismatch'
    await audit(req, {
      action: suspicious ? 'SESSION_SUSPECTED_THEFT' : 'SESSION_EXPIRED',
      outcome: 'DENIED',
      metadata: { reason },
    })
    if (suspicious && s.user) {
      // Possível cookie roubado: encerra TODAS as sessões do usuário (dono legítimo reautentica)
      await req.server.prisma.user.update({ where: { id: s.user.id }, data: { sessionVersion: { increment: 1 } } })
      await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', targetUserId: s.user.id, metadata: { reason } })
    }
    await s.destroy()
    return false
  }

  // IP mudou: só registra e atualiza
  if (s.ip !== req.ip) {
    await audit(req, { action: 'SESSION_IP_CHANGE', outcome: 'SUCCESS', metadata: { previousIp: s.ip } })
    s.ip = req.ip
  }
  // Atualiza lastSeen no máximo a cada 30s
  if (now - s.lastSeen! > TOUCH_INTERVAL_MS) s.lastSeen = now
  return true
}
