import { z } from 'zod'

// Criação: nome e projeto obrigatórios; datas ISO opcionais
export const CreateSprintSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  projectId: z.string().uuid('projectId deve ser um UUID válido'),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

// Edição: campos opcionais + status da sprint
export const UpdateSprintSchema = CreateSprintSchema.partial().extend({
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'DONE']).optional(),
})

// Tipos TypeScript gerados a partir dos schemas
export type CreateSprintInput = z.infer<typeof CreateSprintSchema>
export type UpdateSprintInput = z.infer<typeof UpdateSprintSchema>
