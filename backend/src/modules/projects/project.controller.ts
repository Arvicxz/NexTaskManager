import { FastifyRequest, FastifyReply } from 'fastify'
import { CreateProjectSchema, UpdateProjectSchema } from './project.schema.js'
import {
  getProjectsByUser,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
} from './project.service.js'
import { requireProjectMember, requireProjectManager } from '../../authorization/access.js'

export async function listProjects(req: FastifyRequest, reply: FastifyReply) {
  const projects = await getProjectsByUser(req.server.prisma, req.session.user!)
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
  await requireProjectMember(req.server.prisma, req.session.user!, req.params.id)
  const project = await getProjectById(req.server.prisma, req.session.user!, req.params.id)
  if (!project) {
    return reply.status(404).send({ message: 'Projeto não encontrado' })
  }
  return reply.send(project)
}

export async function updateProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  await requireProjectManager(req.server.prisma, req.session.user!, req.params.id)

  const parsed = UpdateProjectSchema.safeParse(req.body)
  if (!parsed.success) {
    return reply.status(400).send({ message: parsed.error.issues[0].message })
  }

  const project = await updateProject(req.server.prisma, req.session.user!, req.params.id, parsed.data)
  return reply.send(project)
}

export async function deleteProjectHandler(
  req: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  await requireProjectManager(req.server.prisma, req.session.user!, req.params.id)
  await deleteProject(req.server.prisma, req.session.user!, req.params.id)
  return reply.status(204).send()
}
