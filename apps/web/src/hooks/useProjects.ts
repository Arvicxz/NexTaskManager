import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'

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

export function useProjects() {
  return useQuery<ProjectSummary[]>({
    queryKey: ['projects'],
    queryFn: () => api.get<ProjectSummary[]>('/api/projects').then((r) => r.data),
  })
}
