import { z } from 'zod'

export const CreateCommentSchema = z.object({
  text: z.string().min(1, 'Comentário não pode ser vazio').max(2000, 'Máximo de 2000 caracteres'),
  // userId NÃO está aqui — sempre vem de req.session.user.id
})

export type CreateCommentInput = z.infer<typeof CreateCommentSchema>
