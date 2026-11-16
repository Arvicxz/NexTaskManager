import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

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

export function useComments(taskId: string | null | undefined) {
  return useQuery<Comment[]>({
    queryKey: ['comments', taskId],
    queryFn: () =>
      api.get<Comment[]>(`/api/tasks/${taskId}/comments`).then((r) => r.data),
    enabled: !!taskId,
  })
}

export function useCreateComment(taskId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (text: string) =>
      api.post<Comment>(`/api/tasks/${taskId}/comments`, { text }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
    },
  })
}
