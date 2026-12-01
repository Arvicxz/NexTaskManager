import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

// Colunas possíveis de uma tarefa no fluxo
export type TaskStatus = 'backlog' | 'todo' | 'doing' | 'testing' | 'review' | 'done'
// Níveis de prioridade da tarefa
export type TaskPriority = 'low' | 'medium' | 'high'

// Dados resumidos do responsável pela tarefa
export interface TaskAssignee {
  id: string
  name: string
  email: string
}

// Tarefa como vem da API
export interface Task {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  sprintId: string | null
  projectId: string
  assignedToUserId: string | null
  assignee: TaskAssignee | null
  createdAt: string
  updatedAt: string
}

// Resposta paginada de GET /api/tasks
interface KanbanResponse {
  tasks: Task[]
  total: number
  page: number
  take: number
}

/** Teto do backend para listagem de tarefas (MAX_TASK_TAKE). Sem ele, a API devolve só 50. */
const SPRINT_TASKS_TAKE = 500

/** Busca as tarefas de uma sprint para o quadro Kanban. */
export function useKanban(projectId: string | null, sprintId: string | null) {
  return useQuery<KanbanResponse>({
    queryKey: ['kanban', projectId, sprintId],
    queryFn: () =>
      api
        .get<KanbanResponse>('/api/tasks', {
          params: { projectId, sprintId, take: SPRINT_TASKS_TAKE },
        })
        .then((r) => r.data),
    // Só busca com projeto e sprint escolhidos
    enabled: !!projectId && !!sprintId,
  })
}

/**
 * Move a tarefa de coluna com atualização otimista: o card muda na hora e
 * volta para a coluna original se a API recusar.
 */
export function useUpdateTaskStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus; projectId: string; sprintId: string }) =>
      api.put<Task>(`/api/tasks/${id}`, { status }).then((r) => r.data),
    // Antes da API: cancela buscas, guarda o estado e já muda o card
    onMutate: async ({ id, status, projectId, sprintId }) => {
      const key = ['kanban', projectId, sprintId]
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<KanbanResponse>(key)
      if (previous) {
        queryClient.setQueryData<KanbanResponse>(key, {
          ...previous,
          tasks: previous.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
        })
      }
      return { previous }
    },
    // Erro: restaura o estado guardado
    onError: (_err, { projectId, sprintId }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['kanban', projectId, sprintId], context.previous)
      }
    },
    // Sempre: sincroniza o quadro com o servidor
    onSettled: (_data, _err, { projectId, sprintId }) => {
      queryClient.invalidateQueries({ queryKey: ['kanban', projectId, sprintId] })
      // Contagens do dashboard dependem do status
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
    },
  })
}

/** Exclui uma tarefa e recarrega o quadro da sprint. */
export function useDeleteTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; projectId: string; sprintId: string }) =>
      api.delete(`/api/tasks/${id}`),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['kanban', variables.projectId, variables.sprintId],
      })
    },
  })
}

/** Cria uma tarefa e recarrega o quadro da sprint dela. */
export function useCreateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      title: string
      projectId: string
      description?: string
      status?: TaskStatus
      priority?: TaskPriority
      sprintId?: string
      assignedToUserId?: string
      dueDate?: string
    }) => api.post<Task>('/api/tasks', data).then((r) => r.data),
    onSuccess: (task) => {
      queryClient.invalidateQueries({
        queryKey: ['kanban', task.projectId, task.sprintId],
      })
    },
  })
}

/** Edita campos de uma tarefa e recarrega o quadro da sprint dela. */
export function useUpdateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string
      title?: string
      description?: string
      status?: TaskStatus
      priority?: TaskPriority
      sprintId?: string
      assignedToUserId?: string
      dueDate?: string
    }) => api.put<Task>(`/api/tasks/${id}`, data).then((r) => r.data),
    onSuccess: (task) => {
      queryClient.invalidateQueries({
        queryKey: ['kanban', task.projectId, task.sprintId],
      })
    },
  })
}
