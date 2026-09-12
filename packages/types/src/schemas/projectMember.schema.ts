import { z } from 'zod'

export const ProjectMemberSchema = z.object({
  projectId: z.string().uuid(),
  userId: z.string().uuid(),
  joinedAt: z.string().datetime(),
})

export type ProjectMember = z.infer<typeof ProjectMemberSchema>
