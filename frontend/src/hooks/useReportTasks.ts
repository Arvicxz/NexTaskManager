import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { Task } from './useKanban'

// Resposta paginada de GET /api/tasks
interface ReportTasksResponse {
  tasks: Task[]
  total: number
  page: number
  take: number
}

/**
 * Busca todas as tarefas de um projeto para a página de relatórios.
 * Usa take alto para trazer tudo de uma vez (sem paginação de UI).
 */
export function useReportTasks(projectId: string | null) {
  return useQuery<Task[]>({
    queryKey: ['tasks', 'reports', projectId],
    queryFn: () =>
      api
        .get<ReportTasksResponse>('/api/tasks', {
          params: { projectId, take: 500 },
        })
        // Devolve só o array de tarefas
        .then((r) => r.data.tasks),
    enabled: !!projectId,
  })
}
