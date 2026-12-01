import { FastifyInstance } from 'fastify'
import {
  listSprints,
  createSprintHandler,
  updateSprintHandler,
  deleteSprintHandler,
} from './sprint.controller.js'

/** Registra as rotas CRUD de /api/sprints. */
export async function sprintRoutes(fastify: FastifyInstance) {
  fastify.get('/', listSprints)
  fastify.post('/', createSprintHandler)
  fastify.put('/:id', updateSprintHandler)
  fastify.delete('/:id', deleteSprintHandler)
}
