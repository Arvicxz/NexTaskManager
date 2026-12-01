import { z } from 'zod'

// Schema de comentário de uma tarefa
export const CommentSchema = z.object({
  // Ids em formato UUID
  id: z.string().uuid(),
  taskId: z.string().uuid(),
  authorId: z.string().uuid(),
  // Texto obrigatório, não pode ser vazio
  content: z.string().min(1),
  // Data em formato ISO 8601
  createdAt: z.string().datetime(),
})

// Tipo TS gerado a partir do schema
export type Comment = z.infer<typeof CommentSchema>
