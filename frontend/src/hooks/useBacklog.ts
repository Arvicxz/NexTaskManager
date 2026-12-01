import { useMemo } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { Sprint } from './useSprints'
import type { Task } from './useKanban'

// Resposta paginada de GET /api/tasks
interface BacklogTasksResponse {
  tasks: Task[]
  total: number
  page: number
  take: number
}

/**
 * Combina queries de sprints e tarefas do projeto e agrupa as tarefas por sprintId client-side.
 * As queries ['sprints', projectId] e ['tasks', 'backlog', projectId] são reutilizadas
 * pelo SprintCard e pelo KanbanBoard para invalidação cruzada.
 */
export function useBacklog(projectId: string | null) {
  // Sprints do projeto (só roda com projeto escolhido)
  const sprints = useQuery<Sprint[]>({
    queryKey: ['sprints', projectId],
    queryFn: () =>
      api
        .get<Sprint[]>('/api/sprints', { params: { projectId } })
        .then((r) => r.data),
    enabled: !!projectId,
  })

  // Todas as tarefas do projeto (take alto para vir tudo)
  const tasks = useQuery<BacklogTasksResponse>({
    queryKey: ['tasks', 'backlog', projectId],
    queryFn: () =>
      api
        .get<BacklogTasksResponse>('/api/tasks', {
          params: { projectId, take: 500 },
        })
        .then((r) => r.data),
    enabled: !!projectId,
  })

  // Agrupa tarefas por sprint; sem sprint vai para '__backlog__'
  const tasksBySprintId = useMemo<Record<string, Task[]>>(() => {
    if (!tasks.data?.tasks) return {}
    return tasks.data.tasks.reduce<Record<string, Task[]>>((acc, task) => {
      const key = task.sprintId ?? '__backlog__'
      if (!acc[key]) acc[key] = []
      acc[key].push(task)
      return acc
    }, {})
  }, [tasks.data])

  // Carregando enquanto qualquer uma das duas queries carrega
  return {
    sprints: sprints.data ?? [],
    tasksBySprintId,
    isLoading: sprints.isLoading || tasks.isLoading,
  }
}

/**
 * Delete de tarefa no contexto do backlog — invalida a query de tarefas do backlog.
 */
export function useDeleteBacklogTask(projectId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (taskId: string) => api.delete(`/api/tasks/${taskId}`),
    // Recarrega a lista do backlog após excluir
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', 'backlog', projectId] })
    },
  })
}
