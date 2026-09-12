import { FastifyRequest, FastifyReply } from 'fastify'
import { RegisterBodySchema, LoginBodySchema } from './auth.schema.js'
import { registerUser, loginUser } from './auth.service.js'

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
  const parsed = LoginBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const user = await loginUser(req.server.prisma, parsed.data)

  if (!user) {
    // Mensagem genérica intencional — não revela qual campo está errado
    return reply.status(401).send({ message: 'Credenciais inválidas' })
  }

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as 'ADMIN' | 'MANAGER' | 'MEMBER',
  }

  return reply.status(200).send(user)
}

export async function logout(req: FastifyRequest, reply: FastifyReply) {
  await req.session.destroy()
  return reply.status(200).send({ message: 'Logout realizado' })
}

export async function me(req: FastifyRequest, reply: FastifyReply) {
  if (!req.session.user) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
  return reply.status(200).send(req.session.user)
}
