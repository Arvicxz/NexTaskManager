import { FastifyRequest, FastifyReply } from 'fastify'
import {
  RegisterBodySchema,
  LoginBodySchema,
  ForgotPasswordBodySchema,
  ResetPasswordBodySchema,
  ChangePasswordBodySchema,
} from './auth.schema.js'
import {
  buildResetUrl,
  createPasswordResetTokenForUser,
  recordResetRequest,
  resetPassword,
} from './password-reset.service.js'
import { registerUser, loginUser, revokeUserSessions, changeUserPassword } from './auth.service.js'
import {
  hashIdentity,
  limits,
  rejectTooMany,
  safeConsume,
  safePeek,
  safeReset,
} from '../../security/rate-limit.js'
import { refreshSessionUser } from '../../hooks/authenticate.js'
import { passwordProblem, type PasswordContext } from '../../security/password-policy.js'
import { startSession } from '../../security/session-policy.js'
import { audit } from '../../audit/audit.js'

/** Regras que dependem de contexto (nome/email) e consulta de vazamentos. Retorna a mensagem de erro ou null. */
async function newPasswordError(req: FastifyRequest, password: string, ctx: PasswordContext = {}) {
  const problem = passwordProblem(password, ctx)
  if (problem) return problem
  if (await req.server.breachChecker(password)) {
    return 'Esta senha apareceu em vazamentos de dados conhecidos. Escolha outra'
  }
  return null
}

export async function register(req: FastifyRequest, reply: FastifyReply) {
  const parsed = RegisterBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const pwError = await newPasswordError(req, parsed.data.password, parsed.data)
  if (pwError) return reply.status(400).send({ message: pwError })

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
    await audit(req, { action: 'LOGIN', outcome: 'FAILURE', actorUserId: null, actorRole: null, email: parsed.data.email })
    const failed = await safeConsume(req, limits.loginEmail, emailId)
    if (!failed.allowed) req.log.warn({ identity: `email:${emailId}`, ip: req.ip }, 'Conta bloqueada temporariamente por falhas de login')
    // Mensagem genérica intencional — não revela qual campo está errado
    return reply.status(401).send({ message: 'Credenciais inválidas' })
  }

  await safeReset(req, limits.loginEmail, emailId)

  // Novo ID de sessão a cada login (anti fixation); o cookie anterior deixa de valer
  await startSession(
    req,
    { id: user.id, name: user.name, email: user.email, role: user.role as 'ADMIN' | 'MANAGER' | 'MEMBER' },
    user.sessionVersion,
  )
  await audit(req, { action: 'LOGIN', outcome: 'SUCCESS' })

  const { sessionVersion: _v, ...publicUser } = user
  return reply.status(200).send(publicUser)
}

export async function logout(req: FastifyRequest, reply: FastifyReply) {
  // Audita antes de destruir a sessão (depois não há mais usuário). Sem sessão: nada a registrar.
  if (req.session.user) await audit(req, { action: 'LOGOUT', outcome: 'SUCCESS' })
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
  await audit(req, { action: 'LOGOUT_ALL', outcome: 'SUCCESS' })
  await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', targetUserId: req.session.user!.id })
  await req.session.destroy()
  return reply.status(200).send({ message: 'Sessões encerradas em todos os dispositivos' })
}

/**
 * Solicita recuperação de senha. SEMPRE responde 200 com a mesma mensagem,
 * exista ou não o email (evita enumeração de contas).
 */
export async function forgotPassword(req: FastifyRequest, reply: FastifyReply) {
  const parsed = ForgotPasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const generic = { message: 'Se o email estiver cadastrado, enviaremos as instruções de recuperação ou um administrador entrará em contato.' }
  const email = parsed.data.email.trim().toLowerCase()
  const emailId = hashIdentity(email)

  // Limite por email: ao exceder, não envia nada, mas responde igual (não revela nada)
  const emailLimit = await safeConsume(req, limits.passwordResetEmail, emailId)
  if (!emailLimit.allowed) {
    req.log.warn({ scope: limits.passwordResetEmail.scope, identity: `email:${emailId}`, ip: req.ip }, 'Rate limit excedido')
    return reply.status(200).send(generic)
  }

  try {
    // Sempre registra o pedido para o ADMIN atender; envia email só se houver provedor
    const user = await recordResetRequest(req.server.prisma, email)
    if (user && req.server.mailer) {
      const { token } = await createPasswordResetTokenForUser(req.server.prisma, user.id)
      await req.server.mailer.sendPasswordReset(user.email, buildResetUrl(token))
    }
  } catch (err) {
    // Falha interna não pode virar um sinal diferente para quem consulta
    req.log.error({ err }, 'Falha ao processar recuperação de senha')
  }
  return reply.status(200).send(generic)
}

/** Define a nova senha com o token; encerra todas as sessões do usuário. */
export async function resetPasswordHandler(req: FastifyRequest, reply: FastifyReply) {
  const parsed = ResetPasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const pwError = await newPasswordError(req, parsed.data.password)
  if (pwError) return reply.status(400).send({ message: pwError })

  const result = await resetPassword(req.server.prisma, parsed.data.token, parsed.data.password)
  if (!result) {
    await audit(req, { action: 'PASSWORD_RESET', outcome: 'FAILURE', actorUserId: null, actorRole: null })
    return reply.status(400).send({ message: 'Token inválido ou expirado' })
  }
  await audit(req, { action: 'PASSWORD_RESET', outcome: 'SUCCESS', actorUserId: result.userId, targetUserId: result.userId })
  await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', actorUserId: result.userId, targetUserId: result.userId, metadata: { reason: 'password_reset' } })
  // Se quem chamou tinha sessão, ela já foi invalidada pelo sessionVersion; limpa o cookie também
  if (req.session.user) await req.session.destroy()
  return reply.status(200).send({ message: 'Senha alterada. Faça login novamente.' })
}

/**
 * Troca a senha do usuário logado. Exige a senha atual; as DEMAIS sessões são encerradas
 * e a atual recebe um novo ID (continua logada neste dispositivo).
 */
export async function changePasswordHandler(req: FastifyRequest, reply: FastifyReply) {
  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  const parsed = ChangePasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { currentPassword, newPassword } = parsed.data
  const me = req.session.user!

  if (newPassword === currentPassword) {
    return reply.status(400).send({ message: 'A nova senha deve ser diferente da atual' })
  }
  const pwError = await newPasswordError(req, newPassword, me)
  if (pwError) return reply.status(400).send({ message: pwError })

  const result = await changeUserPassword(req.server.prisma, me.id, currentPassword, newPassword)
  if (!result) {
    await audit(req, { action: 'PASSWORD_CHANGE', outcome: 'FAILURE', metadata: { reason: 'wrong_current_password' } })
    return reply.status(400).send({ message: 'Senha atual incorreta' })
  }
  await audit(req, { action: 'PASSWORD_CHANGE', outcome: 'SUCCESS', targetUserId: me.id })
  await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', targetUserId: me.id, metadata: { reason: 'password_change' } })
  await startSession(req, me, result.sessionVersion)
  return reply.send({ message: 'Senha alterada. Os outros dispositivos foram desconectados.' })
}
