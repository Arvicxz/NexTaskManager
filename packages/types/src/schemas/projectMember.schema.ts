import { z } from 'zod'

// Schema do vínculo entre usuário e projeto
export const ProjectMemberSchema = z.object({
  // Projeto e usuário ligados (UUIDs)
  projectId: z.string().uuid(),
  userId: z.string().uuid(),
  // Quando entrou no projeto (ISO 8601)
  joinedAt: z.string().datetime(),
})

// Tipo TS gerado a partir do schema
export type ProjectMember = z.infer<typeof ProjectMemberSchema>
