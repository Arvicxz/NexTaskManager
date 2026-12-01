import { z } from 'zod'

// Schema de tarefa
export const TaskSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  // Sprint opcional: sem ela, a tarefa fica no backlog
  sprintId: z.string().uuid().optional(),
  // Título obrigatório, não pode ser vazio
  title: z.string().min(1),
  description: z.string().optional(),
  // Coluna do fluxo; só aceita estes valores
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']),
  // Prioridade: baixa, média ou alta
  priority: z.enum(['low', 'medium', 'high']),
  // Responsável opcional (UUID do usuário)
  assignedToUserId: z.string().uuid().optional(),
  // Prazo opcional em formato ISO 8601
  dueDate: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
})

// Tipo TS gerado a partir do schema
export type Task = z.infer<typeof TaskSchema>
