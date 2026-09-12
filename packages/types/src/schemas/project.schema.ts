import { z } from 'zod'

export const ProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  ownerId: z.string().uuid(),
  createdAt: z.string().datetime(),
})

export type Project = z.infer<typeof ProjectSchema>
