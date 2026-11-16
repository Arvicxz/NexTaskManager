import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateCommentSchema } from './comment.schema.js'
import { getCommentsByTask, createComment } from './comment.service.js'

export async function listComments(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  try {
    const comments = await getCommentsByTask(req.server.prisma, req.params.id)
    return reply.send(comments)
  } catch (err: any) {
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}

export async function createCommentHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const parsed = CreateCommentSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  try {
    const comment = await createComment(
      req.server.prisma,
      req.params.id,
      parsed.data.text,
      req.session.user!.id
    )
    return reply.status(201).send(comment)
  } catch (err: any) {
    return reply.status(err.statusCode ?? 500).send({ message: err.message })
  }
}
