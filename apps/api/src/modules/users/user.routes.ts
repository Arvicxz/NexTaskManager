import { FastifyInstance } from 'fastify'
import { listAllUsers } from './user.controller.js'

export async function userRoutes(fastify: FastifyInstance) {
  fastify.get('/', listAllUsers)
}
