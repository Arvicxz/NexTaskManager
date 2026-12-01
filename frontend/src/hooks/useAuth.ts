import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuthStore } from '../store/authStore'
import type { User } from '@nextask/types'

/**
 * Hook que verifica a sessão atual do usuário buscando GET /api/auth/me.
 * - staleTime: Infinity → não refaz a query automaticamente (sessão não muda sozinha)
 * - retry: false → em 401 não tenta novamente
 * - Sincroniza o resultado com o authStore (setUser / clearUser)
 */
export function useAuth() {
  // Lê as ações e o usuário atual do store global
  const setUser = useAuthStore((s) => s.setUser)
  const clearUser = useAuthStore((s) => s.clearUser)
  const user = useAuthStore((s) => s.user)

  // Busca o usuário logado no servidor
  const query = useQuery<User>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await api.get<User>('/api/auth/me')
      return res.data
    },
    staleTime: Infinity,
    retry: false,
  })

  // Sessão válida: salva o usuário no store
  useEffect(() => {
    if (query.data) {
      setUser(query.data)
    }
  }, [query.data, setUser])

  // Sessão inválida: limpa o usuário do store
  useEffect(() => {
    if (query.error) {
      clearUser()
    }
  }, [query.error, clearUser])

  // Usa o dado da query; se ainda não houver, cai no do store
  return {
    user: query.data ?? user,
    isLoading: query.isLoading,
  }
}
