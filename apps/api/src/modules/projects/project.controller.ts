import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateProjectSchema, UpdateProjectSchema } from './project.schema.js'
import {
  getProjectsByUser,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
} from './project.service.js'

export async function listProjects(req: FastifyRequest, reply: FastifyReply) {
  const { id: userId, role } = req.session.user!
  const projects = await getProjectsByUser(req.server.prisma, userId, role)
  return reply.send(projects)
}

export async function createProjectHandler(
  req: FastifyRequest,
  reply: FastifyReply
) {
  const { role, id: userId } = req.session.user!

  if (role === 'MEMBER') {
    return reply.status(403).send({ message: 'Sem permissão para criar projetos' })
  }

  const parsed = CreateProjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const project = await createProject(req.server.prisma, parsed.data, userId)
  return reply.status(201).send(project)
}

export async function getProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const project = await getProjectById(req.server.prisma, req.params.id)
  if (!project) {
    return reply.status(404).send({ message: 'Projeto não encontrado' })
  }
  return reply.send(project)
}

export async function updateProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { role } = req.session.user!

  if (role === 'MEMBER') {
    return reply.status(403).send({ message: 'Sem permissão para editar projetos' })
  }

  const parsed = UpdateProjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  try {
    const project = await updateProject(req.server.prisma, req.params.id, parsed.data)
    return reply.send(project)
  } catch {
    return reply.status(404).send({ message: 'Projeto não encontrado' })
  }
}

export async function deleteProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { role } = req.session.user!

  if (role === 'MEMBER') {
    return reply.status(403).send({ message: 'Sem permissão para deletar projetos' })
  }

  try {
    await deleteProject(req.server.prisma, req.params.id)
    return reply.status(204).send()
  } catch {
    return reply.status(404).send({ message: 'Projeto não encontrado' })
  }
}
