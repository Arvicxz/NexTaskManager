import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'

// Membro do projeto com seu papel
export interface ProjectMemberUser {
  id: string
  name: string
  email: string
  role: string
}

// Resumo de sprint exibido no detalhe do projeto
export interface SprintSummary {
  id: string
  name: string
  status: string
  startDate: string | null
  endDate: string | null
}

// Projeto com contagens, carga por pessoa, membros e sprints
export interface ProjectDetail {
  id: string
  name: string
  description: string | null
  ownerId: string
  createdAt: string
  taskCountsByStatus: Record<string, number>
  workloadByAssignee: Array<{ id: string; name: string; count: number }>
  overdueCount: number
  members: ProjectMemberUser[]
  sprints: SprintSummary[]
}

/**
 * Fat GET — busca projeto com dados agregados.
 * Só executa quando id for não-nulo.
 */
export function useProject(id: string | null) {
  return useQuery<ProjectDetail>({
    queryKey: ['project', id],
    queryFn: () => api.get<ProjectDetail>(`/api/projects/${id}`).then((r) => r.data),
    enabled: !!id,
    // Atualiza ao voltar para a aba
    refetchOnWindowFocus: true,
  })
}
