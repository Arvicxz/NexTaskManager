import { FastifyInstance } from 'fastify'
import {
  listProjects,
  createProjectHandler,
  getProjectHandler,
  updateProjectHandler,
  deleteProjectHandler,
} from './project.controller.js'

export async function projectRoutes(fastify: FastifyInstance) {
  fastify.get('/', listProjects)
  fastify.post('/', createProjectHandler)
  fastify.get('/:id', getProjectHandler)
  fastify.put('/:id', updateProjectHandler)
  fastify.delete('/:id', deleteProjectHandler)
}
