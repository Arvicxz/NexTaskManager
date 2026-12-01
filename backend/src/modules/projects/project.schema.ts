import { z } from 'zod'

// Criação: nome obrigatório, descrição e membros (UUIDs) opcionais
export const CreateProjectSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  description: z.string().optional(),
  memberIds: z.array(z.string().uuid()).default([]),
})

// Edição: todos os campos opcionais; memberIds substitui a lista inteira
export const UpdateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  memberIds: z.array(z.string().uuid()).optional(),
})

// Tipos TypeScript gerados a partir dos schemas
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>
export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>
