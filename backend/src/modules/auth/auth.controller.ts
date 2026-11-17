import { FastifyRequest, FastifyReply } from 'fastify'
import { RegisterBodySchema, LoginBodySchema } from './auth.schema.js'
import { registerUser, loginUser, revokeUserSessions } from './auth.service.js'
import {
  hashIdentity,
  limits,
  rejectTooMany,
  safeConsume,
  safePeek,
  safeReset,
} from '../../security/rate-limit.js'
import { refreshSessionUser } from '../../hooks/authenticate.js'

export async function register(req: FastifyRequest, reply: FastifyReply) {
  const parsed = RegisterBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  try {
    const user = await registerUser(req.server.prisma, parsed.data)
    return reply.status(201).send(user)
  } catch (err: any) {
    const statusCode = err.statusCode ?? 500
    return reply.status(statusCode).send({ message: err.message })
  }
}

export async function login(req: FastifyRequest, reply: FastifyReply) {
  // TEMPORÁRIO: diagnóstico de TRUST_PROXY (remover após configurar). Ativa só com DEBUG_PROXY_LOG=true
  if (process.env.DEBUG_PROXY_LOG === 'true') {
    req.log.warn(
      {
        remoteAddress: req.socket.remoteAddress,
        xForwardedFor: req.headers['x-forwarded-for'],
        reqIp: req.ip,
      },
      'DEBUG_PROXY_LOG',
    )
  }
  const parsed = LoginBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Limite por IP (toda tentativa) e bloqueio por email (falhas) — antes de tocar na senha
  const emailId = hashIdentity(parsed.data.email)
  const ipResult = await safeConsume(req, limits.loginIp, `ip:${req.ip}`)
  if (!ipResult.allowed) return rejectTooMany(req, reply, limits.loginIp, ipResult, `ip:${req.ip}`)
  const emailBlock = await safePeek(req, limits.loginEmail, emailId)
  if (!emailBlock.allowed) return rejectTooMany(req, reply, limits.loginEmail, emailBlock, `email:${emailId}`)

  const user = await loginUser(req.server.prisma, parsed.data)

  if (!user) {
    const failed = await safeConsume(req, limits.loginEmail, emailId)
    if (!failed.allowed) req.log.warn({ identity: `email:${emailId}`, ip: req.ip }, 'Conta bloqueada temporariamente por falhas de login')
    // Mensagem genérica intencional — não revela qual campo está errado
    return reply.status(401).send({ message: 'Credenciais inválidas' })
  }

  await safeReset(req, limits.loginEmail, emailId)

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as 'ADMIN' | 'MANAGER' | 'MEMBER',
  }
  req.session.sessionVersion = user.sessionVersion

  const { sessionVersion: _v, ...publicUser } = user
  return reply.status(200).send(publicUser)
}

export async function logout(req: FastifyRequest, reply: FastifyReply) {
  await req.session.destroy()
  return reply.status(200).send({ message: 'Logout realizado' })
}

export async function me(req: FastifyRequest, reply: FastifyReply) {
  // Valida contra o banco: role atualizada e sessão não revogada
  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  return reply.status(200).send(req.session.user)
}

/** Logout de todos os dispositivos: revoga todas as sessões do usuário, inclusive esta. */
export async function logoutAll(req: FastifyRequest, reply: FastifyReply) {
  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  await revokeUserSessions(req.server.prisma, req.session.user!.id)
  await req.session.destroy()
  return reply.status(200).send({ message: 'Sessões encerradas em todos os dispositivos' })
}
