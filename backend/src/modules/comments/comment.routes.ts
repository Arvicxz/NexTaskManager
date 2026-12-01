import { FastifyInstance } from 'fastify'
import { listComments, createCommentHandler } from './comment.controller.js'

// Registrado sob /api/tasks/:id/comments (prefix = /api/tasks)
// O fastify passa o :id do parent para as rotas filhas
export async function commentRoutes(fastify: FastifyInstance) {
  // Lista e cria comentários de uma tarefa
  fastify.get('/:id/comments', listComments)
  fastify.post('/:id/comments', createCommentHandler)
}
