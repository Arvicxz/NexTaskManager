import { useQueryClient } from '@tanstack/react-query'
import { useDeleteSprint, type Sprint } from '../../hooks/useSprints'

interface SprintDeleteModalProps {
  open: boolean
  onClose: () => void
  sprint: Sprint
  taskCount: number
  projectId: string
}

export function SprintDeleteModal({
  open,
  onClose,
  sprint,
  taskCount,
  projectId,
}: SprintDeleteModalProps) {
  const queryClient = useQueryClient()
  const { mutate: deleteSprint, isPending } = useDeleteSprint()

  if (!open) return null

  function handleConfirm() {
    deleteSprint(
      { id: sprint.id, projectId },
      {
        onSuccess: () => {
          // Invalida tanto sprints quanto tarefas do backlog
          queryClient.invalidateQueries({ queryKey: ['sprints', projectId] })
          queryClient.invalidateQueries({ queryKey: ['tasks', 'backlog', projectId] })
          onClose()
        },
      }
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar exclusão de sprint"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-2 text-lg font-bold text-gray-900">Deletar sprint?</h2>

        <p className="mb-1 text-sm text-gray-600">
          Você está prestes a deletar a sprint{' '}
          <span className="font-medium text-gray-800">"{sprint.name}"</span>.
        </p>

        {taskCount > 0 && (
          <p className="mb-4 rounded-lg bg-yellow-50 px-3 py-2 text-sm text-yellow-700">
            ⚠️{' '}
            {taskCount === 1
              ? '1 tarefa será desassociada da sprint'
              : `${taskCount} tarefas serão desassociadas da sprint`}
            {' '}e movidas para o Backlog.
          </p>
        )}

        {taskCount === 0 && <div className="mb-4" />}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex-1 rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            {isPending ? 'Deletando...' : 'Deletar'}
          </button>
        </div>
      </div>
    </div>
  )
}
