import { create } from 'zustand'
import type { User } from '@nextask/types'

// Estado e ações do usuário logado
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
  // Começa sem usuário
  user: null,
  // Salva o usuário logado
  setUser: (user) => set({ user }),
  // Remove o usuário (logout ou sessão inválida)
  clearUser: () => set({ user: null }),
}))
