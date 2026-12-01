import { useQueryClient } from '@tanstack/react-query'
import { useDeleteSprint, type Sprint } from '../../hooks/useSprints'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { button } from '../../components/ui/styles'
import { toast } from '../../store/toastStore'

// Props do modal de exclusão de sprint
interface SprintDeleteModalProps {
  open: boolean
  onClose: () => void
  sprint: Sprint
  taskCount: number
  projectId: string
}

/** Modal que confirma a exclusão de uma sprint. */
export function SprintDeleteModal({ open, onClose, sprint, taskCount, projectId }: SprintDeleteModalProps) {
  // Cache do React Query e mutação de exclusão
  const queryClient = useQueryClient()
  const { mutate: deleteSprint, isPending } = useDeleteSprint()

  // Exclui a sprint e atualiza as listas
  function handleConfirm() {
    deleteSprint(
      { id: sprint.id, projectId },
      {
        onSuccess: () => {
          // Invalida tanto sprints quanto tarefas do backlog
          queryClient.invalidateQueries({ queryKey: ['sprints', projectId] })
          queryClient.invalidateQueries({ queryKey: ['tasks', 'backlog', projectId] })
          toast.success(`${sprint.name} excluída`)
          onClose()
        },
        onError: (err: any) =>
          toast.error(err.response?.data?.message ?? 'Não foi possível excluir a sprint'),
      }
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Excluir sprint?"
      busy={isPending}
      footer={
        <>
          {/* Rodapé: cancelar e confirmar */}
          <button type="button" onClick={onClose} disabled={isPending} className={button.ghost}>
            Cancelar
          </button>
          <button type="button" onClick={handleConfirm} disabled={isPending} className={button.danger}>
            {isPending ? 'Excluindo…' : 'Excluir sprint'}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        A sprint <span className="font-semibold text-slate-900">{sprint.name}</span> será excluída.
      </p>
      {/* Aviso: as tarefas da sprint voltam para o backlog */}
      {taskCount > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {taskCount === 1
              ? '1 tarefa sairá da sprint e voltará para o backlog.'
              : `${taskCount} tarefas sairão da sprint e voltarão para o backlog.`}{' '}
            Nenhuma tarefa é apagada.
          </span>
        </p>
      )}
    </Modal>
  )
}
