import { z } from 'zod'

export const TaskSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  sprintId: z.string().uuid().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']),
  priority: z.enum(['low', 'medium', 'high']),
  assignedToUserId: z.string().uuid().optional(),
  dueDate: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
})

export type Task = z.infer<typeof TaskSchema>
