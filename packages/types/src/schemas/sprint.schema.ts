import { z } from 'zod'

export const SprintSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  name: z.string().min(1),
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'DONE']),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export type Sprint = z.infer<typeof SprintSchema>
