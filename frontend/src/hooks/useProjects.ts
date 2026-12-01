import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'

// Projeto da listagem, com total de tarefas e membros
export interface ProjectSummary {
  id: string
  name: string
  description: string | null
  ownerId: string
  createdAt: string
  _count: {
    tasks: number
    members: number
  }
}

/** Lista os projetos visíveis para o usuário logado. */
export function useProjects() {
  return useQuery<ProjectSummary[]>({
    queryKey: ['projects'],
    queryFn: () => api.get<ProjectSummary[]>('/api/projects').then((r) => r.data),
  })
}
