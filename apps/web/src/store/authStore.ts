import { create } from 'zustand'
import type { User } from '@taskflow/types'

interface AuthState {
  user: User | null
  setUser: (user: User) => void
  clearUser: () => void
}

/**
 * Store global do usuário autenticado.
 * SEM persistência em localStorage — a fonte de verdade é a sessão no servidor Redis.
 * Ao recarregar a página, o hook useAuth busca /api/auth/me para reidratar.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  clearUser: () => set({ user: null }),
}))
