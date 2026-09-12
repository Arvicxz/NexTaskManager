import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

export interface Sprint {
  id: string
  name: string
  status: 'PLANNED' | 'IN_PROGRESS' | 'DONE'
  startDate: string | null
  endDate: string | null
  projectId: string | null
  createdAt: string
}

export function useSprints(projectId: string | null) {
  return useQuery<Sprint[]>({
    queryKey: ['sprints', projectId],
    queryFn: () =>
      api.get<Sprint[]>('/api/sprints', { params: { projectId } }).then((r) => r.data),
    enabled: !!projectId,
  })
}

export function useCreateSprint() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; projectId: string; startDate?: string; endDate?: string }) =>
      api.post<Sprint>('/api/sprints', data).then((r) => r.data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['sprints', variables.projectId] })
    },
  })
}

export function useUpdateSprint() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      projectId,
      ...data
    }: {
      id: string
      projectId: string
      name?: string
      status?: 'PLANNED' | 'IN_PROGRESS' | 'DONE'
      startDate?: string
      endDate?: string
    }) => api.put<Sprint>(`/api/sprints/${id}`, data).then((r) => r.data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['sprints', variables.projectId] })
    },
  })
}

export function useDeleteSprint() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; projectId: string }) =>
      api.delete(`/api/sprints/${id}`),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['sprints', variables.projectId] })
    },
  })
}
