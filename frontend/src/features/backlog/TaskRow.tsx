import { useState } from 'react'
import type { Task } from '../../hooks/useKanban'
import { useDeleteBacklogTask } from '../../hooks/useBacklog'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { button } from '../../components/ui/styles'
import { PRIORITY_META, STATUS_META, formatShortDate, isOverdue } from '../../lib/taskMeta'
import { toast } from '../../store/toastStore'

// Props da linha de tarefa
interface TaskRowProps {
  task: Task
  projectId: string | null
  onEdit: (task: Task) => void
}

/** Linha de tarefa dentro de uma sprint ou do backlog. */
export function TaskRow({ task, projectId, onEdit }: TaskRowProps) {
  // Mostra a confirmação de exclusão
  const [confirming, setConfirming] = useState(false)
  // Mutação de exclusão da tarefa
  const { mutate: deleteTask, isPending: deleting } = useDeleteBacklogTask(projectId)

  // Prazo vencido, status e prioridade da tarefa
  const overdue = isOverdue(task)
  const status = STATUS_META[task.status]
  const priority = PRIORITY_META[task.priority]

  // Exclui a tarefa e avisa o resultado
  function handleDelete() {
    deleteTask(task.id, {
      onSuccess: () => {
        setConfirming(false)
        toast.success('Tarefa excluída')
      },
      onError: (err: any) =>
        toast.error(err.response?.data?.message ?? 'Não foi possível excluir a tarefa'),
    })
  }

  return (
    <li
      className={`group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50/70 ${
        overdue ? 'shadow-[inset_2px_0_0_theme(colors.rose.400)]' : ''
      }`}
    >
      {/* Bolinha com a cor do status */}
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${status.dot}`}
        title={status.label}
        aria-hidden="true"
      />

      {/* Título — clicar abre a edição */}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onEdit(task)}
          className="block max-w-full truncate text-left text-sm font-medium text-slate-800 hover:text-brand-700"
        >
          {task.title}
        </button>
        {/* Status e selo de atrasada */}
        <p className="text-[11px] text-slate-400">
          <span className="sr-only">Status: </span>
          {status.label}
          {overdue && <span className="ml-1.5 font-semibold text-rose-600">• Atrasada</span>}
        </p>
      </div>

      {/* Selo de prioridade */}
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${priority.badge}`}>
        {priority.label}
      </span>

      {/* Prazo (oculto no mobile) */}
      <span
        className={`hidden w-16 shrink-0 text-right text-xs tabular-nums sm:block ${
          overdue ? 'font-semibold text-rose-600' : 'text-slate-500'
        }`}
      >
        {task.dueDate ? formatShortDate(task.dueDate) : '—'}
      </span>

      {/* Responsável ou marcador vazio (oculto no mobile) */}
      <span className="hidden w-6 shrink-0 sm:block">
        {task.assignee ? (
          <Avatar name={task.assignee.name} size="xs" />
        ) : (
          <span className="block h-6 w-6 rounded-full border border-dashed border-slate-300" title="Sem responsável">
            <span className="sr-only">Sem responsável</span>
          </span>
        )}
      </span>

      {/* Ações */}
      {confirming ? (
        <div className="flex shrink-0 items-center gap-1">
          {/* Confirmação de exclusão */}
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-md bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting ? 'Excluindo…' : 'Excluir'}
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center transition-opacity lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          {/* Editar e excluir (aparecem no hover em telas grandes) */}
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={button.icon}
            aria-label={`Editar "${task.title}"`}
          >
            <Icon name="pencil" className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={button.iconDanger}
            aria-label={`Excluir "${task.title}"`}
          >
            <Icon name="trash" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}
