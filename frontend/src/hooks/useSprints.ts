import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

// Sprint como vem da API
export interface Sprint {
  id: string
  name: string
  status: 'PLANNED' | 'IN_PROGRESS' | 'DONE'
  startDate: string | null
  endDate: string | null
  projectId: string | null
  createdAt: string
}

/** Lista as sprints de um projeto (só roda com projeto escolhido). */
export function useSprints(projectId: string | null) {
  return useQuery<Sprint[]>({
    queryKey: ['sprints', projectId],
    queryFn: () =>
      api.get<Sprint[]>('/api/sprints', { params: { projectId } }).then((r) => r.data),
    enabled: !!projectId,
  })
}

/** Cria uma sprint e recarrega a lista do projeto. */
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

/** Edita uma sprint (nome, status, datas) e recarrega a lista. */
export function useUpdateSprint() {
  const queryClient = useQueryClient()
  return useMutation({
    // projectId fica fora do corpo; só serve para invalidar o cache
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

/** Exclui uma sprint e recarrega a lista do projeto. */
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
