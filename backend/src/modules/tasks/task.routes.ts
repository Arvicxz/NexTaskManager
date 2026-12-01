import { FastifyInstance } from 'fastify'
import {
  listTasks,
  createTaskHandler,
  updateTaskHandler,
  deleteTaskHandler,
} from './task.controller.js'

/** Registra as rotas CRUD de /api/tasks. */
export async function taskRoutes(fastify: FastifyInstance) {
  fastify.get('/', listTasks)
  fastify.post('/', createTaskHandler)
  fastify.put('/:id', updateTaskHandler)
  fastify.delete('/:id', deleteTaskHandler)
}
