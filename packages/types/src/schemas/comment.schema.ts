import { z } from 'zod'

export const CommentSchema = z.object({
  id: z.string().uuid(),
  taskId: z.string().uuid(),
  authorId: z.string().uuid(),
  content: z.string().min(1),
  createdAt: z.string().datetime(),
})

export type Comment = z.infer<typeof CommentSchema>
