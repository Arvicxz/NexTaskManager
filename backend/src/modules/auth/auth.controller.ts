// Dependências: schemas, serviços, rate limit, sessão, senha e auditoria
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

/** Cadastra um novo usuário (role MEMBER). */
export async function register(req: FastifyRequest, reply: FastifyReply) {
  // Valida o corpo da requisição
  const parsed = RegisterBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Aplica a política de senha (contexto + vazamentos)
  const pwError = await newPasswordError(req, parsed.data.password, parsed.data)
  if (pwError) return reply.status(400).send({ message: pwError })

  // Cria o usuário; erros com statusCode (ex.: 409) viram resposta
  try {
    const user = await registerUser(req.server.prisma, parsed.data)
    return reply.status(201).send(user)
  } catch (err: any) {
    const statusCode = err.statusCode ?? 500
    return reply.status(statusCode).send({ message: err.message })
  }
}

/** Faz login: valida, aplica rate limit, confere senha e cria a sessão. */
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
  // Valida o corpo da requisição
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

  // Confere email e senha no banco
  const user = await loginUser(req.server.prisma, parsed.data)

  // Falhou: audita, conta a falha para o bloqueio por email e responde 401
  if (!user) {
    await audit(req, { action: 'LOGIN', outcome: 'FAILURE', actorUserId: null, actorRole: null, email: parsed.data.email })
    const failed = await safeConsume(req, limits.loginEmail, emailId)
    if (!failed.allowed) req.log.warn({ identity: `email:${emailId}`, ip: req.ip }, 'Conta bloqueada temporariamente por falhas de login')
    // Mensagem genérica intencional — não revela qual campo está errado
    return reply.status(401).send({ message: 'Credenciais inválidas' })
  }

  // Sucesso: zera o contador de falhas do email
  await safeReset(req, limits.loginEmail, emailId)

  // Novo ID de sessão a cada login (anti fixation); o cookie anterior deixa de valer
  await startSession(
    req,
    { id: user.id, name: user.name, email: user.email, role: user.role as 'ADMIN' | 'MANAGER' | 'MEMBER' },
    user.sessionVersion,
  )
  await audit(req, { action: 'LOGIN', outcome: 'SUCCESS' })

  // Remove sessionVersion da resposta
  const { sessionVersion: _v, ...publicUser } = user
  return reply.status(200).send(publicUser)
}

/** Encerra a sessão atual. */
export async function logout(req: FastifyRequest, reply: FastifyReply) {
  // Audita antes de destruir a sessão (depois não há mais usuário). Sem sessão: nada a registrar.
  if (req.session.user) await audit(req, { action: 'LOGOUT', outcome: 'SUCCESS' })
  await req.session.destroy()
  return reply.status(200).send({ message: 'Logout realizado' })
}

/** Retorna o usuário da sessão atual. */
export async function me(req: FastifyRequest, reply: FastifyReply) {
  // Valida contra o banco: role atualizada e sessão não revogada
  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  return reply.status(200).send(req.session.user)
}

/** Logout de todos os dispositivos: revoga todas as sessões do usuário, inclusive esta. */
export async function logoutAll(req: FastifyRequest, reply: FastifyReply) {
  // Exige sessão válida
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
  // Valida o corpo da requisição
  const parsed = ForgotPasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Resposta única para todos os casos
  const generic = { message: 'Se o email estiver cadastrado, enviaremos as instruções de recuperação ou um administrador entrará em contato.' }
  // Normaliza o email antes de usar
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
// Valida o corpo da requisição
export async function resetPasswordHandler(req: FastifyRequest, reply: FastifyReply) {
  const parsed = ResetPasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Aplica a política de senha
  const pwError = await newPasswordError(req, parsed.data.password)
  if (pwError) return reply.status(400).send({ message: pwError })

  // Tenta trocar a senha com o token
  const result = await resetPassword(req.server.prisma, parsed.data.token, parsed.data.password)
  // Token inválido/expirado: audita a falha e responde 400
  if (!result) {
    await audit(req, { action: 'PASSWORD_RESET', outcome: 'FAILURE', actorUserId: null, actorRole: null })
    return reply.status(400).send({ message: 'Token inválido ou expirado' })
  }
  // Sucesso: audita a troca e a revogação das sessões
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
  // Exige sessão válida
  if (!(await refreshSessionUser(req))) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  // Valida o corpo da requisição
  const parsed = ChangePasswordBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { currentPassword, newPassword } = parsed.data
  const me = req.session.user!

  // Regra: nova senha não pode ser igual à atual
  if (newPassword === currentPassword) {
    return reply.status(400).send({ message: 'A nova senha deve ser diferente da atual' })
  }
  // Aplica a política de senha (com nome/email do usuário)
  const pwError = await newPasswordError(req, newPassword, me)
  if (pwError) return reply.status(400).send({ message: pwError })

  // Confere a senha atual e grava a nova
  const result = await changeUserPassword(req.server.prisma, me.id, currentPassword, newPassword)
  // Senha atual errada: audita e responde 400
  if (!result) {
    await audit(req, { action: 'PASSWORD_CHANGE', outcome: 'FAILURE', metadata: { reason: 'wrong_current_password' } })
    return reply.status(400).send({ message: 'Senha atual incorreta' })
  }
  // Sucesso: audita e renova a sessão atual com a nova versão
  await audit(req, { action: 'PASSWORD_CHANGE', outcome: 'SUCCESS', targetUserId: me.id })
  await audit(req, { action: 'SESSIONS_REVOKED', outcome: 'SUCCESS', targetUserId: me.id, metadata: { reason: 'password_change' } })
  await startSession(req, me, result.sessionVersion)
  return reply.send({ message: 'Senha alterada. Os outros dispositivos foram desconectados.' })
}
