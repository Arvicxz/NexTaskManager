import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

// Comentário de tarefa com o autor resumido
export interface Comment {
  id: string
  text: string
  createdAt: string
  userId: string
  taskId: string
  author: {
    id: string
    name: string
  }
}

/** Lista os comentários de uma tarefa (só roda com taskId). */
export function useComments(taskId: string | null | undefined) {
  return useQuery<Comment[]>({
    queryKey: ['comments', taskId],
    queryFn: () =>
      api.get<Comment[]>(`/api/tasks/${taskId}/comments`).then((r) => r.data),
    enabled: !!taskId,
  })
}

/** Cria um comentário na tarefa e recarrega a lista. */
export function useCreateComment(taskId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (text: string) =>
      api.post<Comment>(`/api/tasks/${taskId}/comments`, { text }).then((r) => r.data),
    // Atualiza os comentários da tarefa após criar
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
    },
  })
}
