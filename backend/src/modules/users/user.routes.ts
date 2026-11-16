import { FastifyInstance } from 'fastify'
import { listAllUsers, deleteUserHandler } from './user.controller.js'

export async function userRoutes(fastify: FastifyInstance) {
  fastify.get('/', listAllUsers)
  fastify.delete('/:id', deleteUserHandler)
}
