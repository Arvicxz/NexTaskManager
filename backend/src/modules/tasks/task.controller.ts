import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateTaskSchema, UpdateTaskSchema, ListTasksQuerySchema } from './task.schema.js'
import { getTasks, createTask, updateTask, deleteTask } from './task.service.js'
import {
  requireProjectMember,
  requireTaskAccess,
  requireTaskDelete,
  assertTaskLinks,
  assertSameProject,
  assertSprintInProject,
} from '../../authorization/access.js'

/** Lista as tarefas de um projeto, com filtros e paginação. */
export async function listTasks(
  req: FastifyRequest<{
    Querystring: { projectId?: string; sprintId?: string; status?: string; page?: string; take?: string }
  }>,
  reply: FastifyReply
) {
  // Validação: projectId é obrigatório na query
  if (!req.query.projectId) {
    return reply.status(400).send({ message: 'projectId é obrigatório' })
  }
  // Valida os filtros da query
  const parsedQuery = ListTasksQuerySchema.safeParse(req.query)
  if (!parsedQuery.success) {
    return reply.status(400).send({ message: parsedQuery.error.issues[0].message })
  }
  const { projectId, sprintId, status, page, take } = parsedQuery.data
  const { prisma } = req.server
  // Regra: só membros do projeto podem listar
  await requireProjectMember(prisma, req.session.user!, projectId)
  // Filtro por sprint: a sprint precisa ser do mesmo projeto
  if (sprintId) await assertSprintInProject(prisma, projectId, sprintId)
  const result = await getTasks(prisma, { projectId, sprintId, status, page, take })
  return reply.send(result)
}

/** Cria uma tarefa no projeto. */
export async function createTaskHandler(req: FastifyRequest, reply: FastifyReply) {
  // Valida o corpo da requisição
  const parsed = CreateTaskSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { prisma } = req.server
  // Regra: só membros do projeto podem criar tarefas
  await requireProjectMember(prisma, req.session.user!, parsed.data.projectId)
  // Regra: sprint e responsável devem ser do mesmo projeto
  await assertTaskLinks(prisma, parsed.data.projectId, parsed.data)
  // Criador é sempre o usuário da sessão
  const task = await createTask(prisma, parsed.data, req.session.user!.id)
  return reply.status(201).send(task)
}

/** Atualiza uma tarefa. */
export async function updateTaskHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Valida o corpo da requisição
  const parsed = UpdateTaskSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }
  const { prisma } = req.server
  // Regra: precisa ter acesso ao projeto da tarefa
  const { task: existing } = await requireTaskAccess(prisma, req.session.user!, req.params.id)
  // Regra: a tarefa não pode mudar de projeto
  assertSameProject(existing.projectId, (req.body as { projectId?: unknown } | null)?.projectId)
  // Regra: sprint e responsável devem ser do mesmo projeto
  await assertTaskLinks(prisma, existing.projectId, parsed.data)
  // Salva e registra quem fez a alteração
  const task = await updateTask(prisma, req.params.id, existing.projectId, parsed.data, req.session.user!.id)
  return reply.send(task)
}

/** Exclui uma tarefa (ADMIN, gestor do projeto ou criador). */
export async function deleteTaskHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  // Regra: verifica permissão de exclusão
  const { task } = await requireTaskDelete(req.server.prisma, req.session.user!, req.params.id)
  await deleteTask(req.server.prisma, req.params.id, task.projectId)
  return reply.status(204).send()
}
