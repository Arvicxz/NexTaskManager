import { create } from 'zustand'

// Tipo visual do aviso: sucesso ou erro
export type ToastTone = 'success' | 'error'

// Um aviso na tela
interface Toast {
  id: number
  message: string
  tone: ToastTone
}

// Estado da fila de avisos e ações para mostrar/fechar
interface ToastState {
  toasts: Toast[]
  show: (message: string, tone?: ToastTone) => void
  dismiss: (id: number) => void
}

// Tempo que cada aviso fica visível
const DURATION_MS = 3200
// Contador para gerar ids únicos
let nextId = 1

/** Fila de notificações curtas (feedback de ações como mover ou salvar tarefa). */
export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  // Adiciona um aviso e agenda sua remoção
  show: (message, tone = 'success') => {
    const id = nextId++
    // Mantém no máximo 3 visíveis para não cobrir o conteúdo
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }))
    setTimeout(() => get().dismiss(id), DURATION_MS)
  },
  // Remove o aviso pelo id
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

/** Atalho para disparar toasts fora de componentes (ex.: callbacks de mutation). */
export const toast = {
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error'),
}
