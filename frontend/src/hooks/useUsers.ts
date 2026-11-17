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

export interface ResetRequest {
  id: string
  createdAt: string
  user: { id: string; name: string; email: string }
}

export interface ResetLink {
  url: string
  expiresAt: string
}

export function useResetRequests() {
  return useQuery<ResetRequest[]>({
    queryKey: ['users', 'reset-requests'],
    queryFn: () => api.get<ResetRequest[]>('/api/users/reset-requests').then((r) => r.data),
  })
}

/** Gera o link de redefinição (uso único, 30 min). O link só vem nesta resposta. */
export function useCreateResetLink() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) =>
      api.post<ResetLink>(`/api/users/${userId}/reset-link`).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', 'reset-requests'] })
    },
  })
}
