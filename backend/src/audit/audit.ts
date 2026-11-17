import type { FastifyRequest } from 'fastify'
import { Prisma } from '@prisma/client'
import { HttpError } from '../authorization/access.js'
import { hashIdentity } from '../security/rate-limit.js'

export type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'SESSIONS_REVOKED'
  | 'SESSION_EXPIRED'
  | 'SESSION_SUSPECTED_THEFT'
  | 'SESSION_IP_CHANGE'
  | 'ROLE_CHANGE'
  | 'USER_DELETE'
  | 'USER_DISABLE'
  | 'USER_ENABLE'
  | 'PROJECT_CREATE'
  | 'PROJECT_UPDATE'
  | 'PROJECT_DELETE'
  | 'PROJECT_MEMBERS_CHANGE'
  | 'PASSWORD_RESET_LINK'
  | 'PASSWORD_RESET'
  | 'PASSWORD_CHANGE'

export type AuditOutcome = 'SUCCESS' | 'FAILURE' | 'DENIED'

export type AuditEvent = {
  action: AuditAction
  outcome: AuditOutcome
  /** Quando omitido, usa o usuário da sessão. */
  actorUserId?: string | null
  actorRole?: string | null
  targetUserId?: string | null
  projectId?: string | null
  /** Email de tentativa sem usuário identificado: só o hash é gravado. */
  email?: string
  metadata?: Record<string, unknown>
}

const SENSITIVE_KEY = /pass(word)?|token|secret|cookie|authorization|hash|email/i

/** Remove recursivamente chaves sensíveis: defesa em profundidade contra vazamento. */
export function sanitizeMetadata(value: unknown, depth = 0): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined || depth > 4) return undefined
  if (Array.isArray(value)) {
    return value.map((v) => sanitizeMetadata(v, depth + 1) ?? null) as Prisma.InputJsonArray
  }
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue> = {}
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(k)) continue
      const s = sanitizeMetadata(v, depth + 1)
      if (s !== undefined) out[k] = s
    }
    return out
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  return undefined
}

/**
 * Grava o evento no banco e no log estruturado. NUNCA lança: falha de auditoria
 * não pode derrubar a operação de negócio (é registrada como erro no log).
 */
export async function audit(req: FastifyRequest, event: AuditEvent): Promise<void> {
  const session = req.session?.user
  const record = {
    action: event.action,
    outcome: event.outcome,
    actorUserId: event.actorUserId === undefined ? (session?.id ?? null) : event.actorUserId,
    actorRole: event.actorRole === undefined ? (session?.role ?? null) : event.actorRole,
    targetUserId: event.targetUserId ?? null,
    projectId: event.projectId ?? null,
    requestId: String(req.id),
    ip: req.ip ?? null,
    identityHash: event.email ? hashIdentity(event.email) : null,
  }
  const metadata = sanitizeMetadata(event.metadata)

  req.log.info({ audit: { ...record, metadata } }, `audit ${event.action} ${event.outcome}`)
  try {
    await req.server.prisma.auditLog.create({
      data: { ...record, ...(metadata !== undefined ? { metadata } : {}) },
    })
  } catch (err) {
    req.log.error({ err, audit: record }, 'Falha ao gravar registro de auditoria')
  }
}

/**
 * Executa a operação e audita o resultado: SUCCESS, DENIED (HttpError 401/403/404)
 * ou FAILURE (demais erros). Repropaga o erro original.
 */
export async function withAudit<T>(
  req: FastifyRequest,
  event: Omit<AuditEvent, 'outcome'>,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const result = await fn()
    await audit(req, { ...event, outcome: 'SUCCESS' })
    return result
  } catch (err) {
    const denied = err instanceof HttpError && [401, 403, 404].includes(err.statusCode)
    await audit(req, { ...event, outcome: denied ? 'DENIED' : 'FAILURE' })
    throw err
  }
}
