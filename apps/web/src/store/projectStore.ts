import { create } from 'zustand'

interface ProjectState {
  activeProjectId: string | null
  setActiveProjectId: (id: string | null) => void
}

/**
 * Store do projeto ativo na sidebar.
 * Lido por Dashboard, Kanban e Backlog para saber qual projeto exibir.
 */
export const useProjectStore = create<ProjectState>((set) => ({
  activeProjectId: null,
  setActiveProjectId: (id) => set({ activeProjectId: id }),
}))
