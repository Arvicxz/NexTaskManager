import { z } from 'zod'
import { pageField, takeField, MAX_TASK_TAKE } from '../../common/pagination.js'

// Valores aceitos para status e prioridade da tarefa
const TaskStatusEnum = z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done'])
const TaskPriorityEnum = z.enum(['low', 'medium', 'high'])

// Criação: título e projeto obrigatórios; demais campos opcionais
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

// Filtros de listagem: tipos validados (page/take limitados) em vez de Number() cego
export const ListTasksQuerySchema = z.object({
  projectId: z.string().uuid('projectId deve ser um UUID válido'),
  sprintId: z.string().uuid('sprintId deve ser um UUID válido').optional(),
  status: TaskStatusEnum.optional(),
  page: pageField,
  take: takeField(MAX_TASK_TAKE, 50),
})

// Tipos TypeScript gerados a partir dos schemas
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>
export type TaskStatus = z.infer<typeof TaskStatusEnum>
export type TaskPriority = z.infer<typeof TaskPriorityEnum>
