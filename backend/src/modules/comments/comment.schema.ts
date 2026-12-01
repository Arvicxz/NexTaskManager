import { z } from 'zod'

// Validação do novo comentário: texto de 1 a 2000 caracteres
export const CreateCommentSchema = z.object({
  text: z.string().min(1, 'Comentário não pode ser vazio').max(2000, 'Máximo de 2000 caracteres'),
  // userId NÃO está aqui — sempre vem de req.session.user.id
})

// Tipo TypeScript gerado a partir do schema
export type CreateCommentInput = z.infer<typeof CreateCommentSchema>
