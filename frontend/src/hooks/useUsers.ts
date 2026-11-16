import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

export interface AdminUser {
  id: string
  name: string
  email: string
  role: 'ADMIN' | 'MANAGER' | 'MEMBER'
  createdAt: string
}

export function useAdminUsers() {
  return useQuery<AdminUser[]>({
    queryKey: ['users', 'admin'],
    queryFn: () => api.get<AdminUser[]>('/api/users').then((r) => r.data),
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => api.delete(`/api/users/${userId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', 'admin'] })
    },
  })
}
