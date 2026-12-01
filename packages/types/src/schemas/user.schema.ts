import { z } from 'zod'

// Schema de usuário (sem senha)
export const UserSchema = z.object({
  id: z.string().uuid(),
  // Nome obrigatório, não pode ser vazio
  name: z.string().min(1),
  // Precisa ser um e-mail válido
  email: z.string().email(),
  // Papel: administrador, gerente ou membro
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER']),
  // Data em formato ISO 8601
  createdAt: z.string().datetime(),
})

// Tipo TS gerado a partir do schema
export type User = z.infer<typeof UserSchema>
