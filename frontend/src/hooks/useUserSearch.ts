import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import api from '../lib/api'

export interface DirectoryUser {
  id: string
  name: string
  email: string
}

/** Atrasa a atualização de um valor até o usuário parar de digitar. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

/**
 * Diretório de usuários para escolher membros de projeto (ADMIN e MANAGER).
 * GET /api/users/search — devolve só id, nome e email; até 50 por busca.
 */
export function useUserSearch(query: string, enabled: boolean) {
  const q = useDebouncedValue(query.trim())
  return useQuery<DirectoryUser[]>({
    queryKey: ['users', 'search', q],
    queryFn: () =>
      api
        .get<DirectoryUser[]>('/api/users/search', { params: { q: q || undefined, take: 50 } })
        .then((r) => r.data),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}
