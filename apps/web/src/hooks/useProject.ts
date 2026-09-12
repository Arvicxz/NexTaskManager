import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'

export interface ProjectMemberUser {
  id: string
  name: string
  email: string
  role: string
}

export interface SprintSummary {
  id: string
  name: string
  status: string
  startDate: string | null
  endDate: string | null
}

export interface ProjectDetail {
  id: string
  name: string
  description: string | null
  ownerId: string
  createdAt: string
  taskCountsByStatus: Record<string, number>
  workloadByResponsible: Array<{ responsible: string | null; _count: { id: number } }>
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
    refetchOnWindowFocus: true,
  })
}
