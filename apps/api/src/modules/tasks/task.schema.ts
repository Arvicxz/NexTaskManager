import { z } from 'zod'

const TaskStatusEnum = z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done'])
const TaskPriorityEnum = z.enum(['low', 'medium', 'high'])

export const CreateTaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  projectId: z.string().uuid('projectId deve ser um UUID válido'),
  description: z.string().optional(),
  status: TaskStatusEnum.optional(),
  priority: TaskPriorityEnum.optional(),
  sprintId: z.string().uuid().optional(),
  assignedToUserId: z.string().uuid().optional(),
  dueDate: z.string().datetime().optional(),
  // NUNCA incluir createdAt — imutável após criação
})

// UpdateTaskSchema: sem projectId, sem createdAt — todos os campos opcionais
export const UpdateTaskSchema = CreateTaskSchema.omit({ projectId: true }).partial()

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>
export type TaskStatus = z.infer<typeof TaskStatusEnum>
export type TaskPriority = z.infer<typeof TaskPriorityEnum>
