import { FastifyRequest, FastifyReply } from 'fastify'
import { parsePage } from '../../common/pagination.js'
import { CreateCommentSchema } from './comment.schema.js'
import { getCommentsByTask, createComment } from './comment.service.js'
import { requireTaskAccess } from '../../authorization/access.js'

/** Lista os comentários de uma tarefa (paginado). */
export async function listComments(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Regra: só quem tem acesso à tarefa pode ver os comentários
  await requireTaskAccess(req.server.prisma, req.session.user!, req.params.id)
  // Lê e valida a paginação da query
  const page = parsePage(req.query)
  if ('error' in page) return reply.status(400).send({ message: page.error })
  const comments = await getCommentsByTask(req.server.prisma, req.params.id, page)
  return reply.send(comments)
}

/** Cria um comentário na tarefa em nome do usuário logado. */
export async function createCommentHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Valida o corpo da requisição
  const parsed = CreateCommentSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  // Regra: só quem tem acesso à tarefa pode comentar
  await requireTaskAccess(req.server.prisma, req.session.user!, req.params.id)
  // Autor sempre é o usuário da sessão
  const comment = await createComment(
    req.server.prisma,
    req.params.id,
    parsed.data.text,
    req.session.user!.id
  )
  return reply.status(201).send(comment)
}
