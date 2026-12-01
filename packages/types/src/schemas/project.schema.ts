import { z } from 'zod'

// Schema de projeto
export const ProjectSchema = z.object({
  id: z.string().uuid(),
  // Nome obrigatório, não pode ser vazio
  name: z.string().min(1),
  // Descrição opcional
  description: z.string().optional(),
  // Dono do projeto (UUID do usuário)
  ownerId: z.string().uuid(),
  // Data em formato ISO 8601
  createdAt: z.string().datetime(),
})

// Tipo TS gerado a partir do schema
export type Project = z.infer<typeof ProjectSchema>
