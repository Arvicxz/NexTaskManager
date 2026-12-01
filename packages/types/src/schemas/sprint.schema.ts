import { z } from 'zod'

// Schema de sprint
export const SprintSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  // Nome obrigatório, não pode ser vazio
  name: z.string().min(1),
  // Só aceita: planejada, em andamento ou concluída
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'DONE']),
  // Datas opcionais em formato ISO 8601
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

// Tipo TS gerado a partir do schema
export type Sprint = z.infer<typeof SprintSchema>
