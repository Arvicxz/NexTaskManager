import { z } from 'zod'

export const CreateSprintSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  projectId: z.string().uuid('projectId deve ser um UUID válido'),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export const UpdateSprintSchema = CreateSprintSchema.partial().extend({
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'DONE']).optional(),
})

export type CreateSprintInput = z.infer<typeof CreateSprintSchema>
export type UpdateSprintInput = z.infer<typeof UpdateSprintSchema>
