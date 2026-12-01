import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import api from '../lib/api'

// Usuário do diretório (só dados públicos)
export interface DirectoryUser {
  id: string
  name: string
  email: string
}

/** Atrasa a atualização de um valor até o usuário parar de digitar. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)
  // Reinicia o timer a cada mudança; só aplica após a pausa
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
  // Termo sem espaços e com debounce
  const q = useDebouncedValue(query.trim())
  return useQuery<DirectoryUser[]>({
    queryKey: ['users', 'search', q],
    queryFn: () =>
      api
        // Busca vazia não manda o parâmetro q
        .get<DirectoryUser[]>('/api/users/search', { params: { q: q || undefined, take: 50 } })
        .then((r) => r.data),
    enabled,
    // Mantém a lista anterior enquanto a nova carrega
    placeholderData: keepPreviousData,
    // Resultado vale por 30s
    staleTime: 30_000,
  })
}
