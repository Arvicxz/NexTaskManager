import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import api from '../../lib/api'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'

// Props: id do projeto a excluir
interface ProjectDeleteButtonProps {
  projectId: string
}

/** Botão de excluir projeto, com confirmação em linha. */
export function ProjectDeleteButton({ projectId }: ProjectDeleteButtonProps) {
  // Cache do React Query, projeto ativo e usuário logado
  const queryClient = useQueryClient()
  const { activeProjectId, setActiveProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)
  // Mostra a confirmação e o estado de carregamento
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)

  // Só exibe para ADMIN e MANAGER
  if (!user || user.role === 'MEMBER') return null

  // Exclui o projeto na API e atualiza a lista
  async function handleDelete() {
    try {
      setLoading(true)
      await api.delete(`/api/projects/${projectId}`)
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      // Se deletou o projeto ativo, reseta a seleção
      if (activeProjectId === projectId) {
        setActiveProjectId(null)
      }
      setConfirming(false)
    } catch {
      // erro silencioso — será tratado via toast nas próximas iterações
    } finally {
      setLoading(false)
    }
  }

  // Modo confirmação: pergunta antes de excluir
  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500">Confirmar exclusão?</span>
        <button
          onClick={handleDelete}
          disabled={loading}
          className="text-xs text-red-600 font-medium hover:underline disabled:opacity-60"
        >
          {loading ? 'Deletando...' : 'Sim, deletar'}
        </button>
        <button
          onClick={() => setConfirming(false)}
          className="text-xs text-gray-500 hover:underline"
        >
          Cancelar
        </button>
      </div>
    )
  }

  // Estado inicial: botão que abre a confirmação
  return (
    <button
      onClick={() => setConfirming(true)}
      className="text-xs text-red-500 hover:text-red-700 hover:underline"
      aria-label="Deletar projeto"
    >
      Deletar projeto
    </button>
  )
}
