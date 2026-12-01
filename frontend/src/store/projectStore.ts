import { create } from 'zustand'

// Estado e ação do projeto selecionado
interface ProjectState {
  activeProjectId: string | null
  setActiveProjectId: (id: string | null) => void
}

/**
 * Store do projeto ativo na sidebar.
 * Lido por Dashboard, Kanban e Backlog para saber qual projeto exibir.
 */
export const useProjectStore = create<ProjectState>((set) => ({
  // Começa sem projeto selecionado
  activeProjectId: null,
  // Troca o projeto ativo
  setActiveProjectId: (id) => set({ activeProjectId: id }),
}))
