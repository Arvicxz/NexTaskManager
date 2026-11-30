import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

export type TaskStatus = 'backlog' | 'todo' | 'doing' | 'testing' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high'

export interface TaskAssignee {
  id: string
  name: string
  email: string
}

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

interface KanbanResponse {
  tasks: Task[]
  total: number
  page: number
  take: number
}

/** Teto do backend para listagem de tarefas (MAX_TASK_TAKE). Sem ele, a API devolve só 50. */
const SPRINT_TASKS_TAKE = 500

export function useKanban(projectId: string | null, sprintId: string | null) {
  return useQuery<KanbanResponse>({
    queryKey: ['kanban', projectId, sprintId],
    queryFn: () =>
      api
        .get<KanbanResponse>('/api/tasks', {
          params: { projectId, sprintId, take: SPRINT_TASKS_TAKE },
        })
        .then((r) => r.data),
    enabled: !!projectId && !!sprintId,
  })
}

export function useUpdateTaskStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus; projectId: string; sprintId: string }) =>
      api.put<Task>(`/api/tasks/${id}`, { status }).then((r) => r.data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['kanban', variables.projectId, variables.sprintId],
      })
    },
  })
}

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
