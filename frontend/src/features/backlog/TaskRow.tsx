import { useState } from 'react'
import type { Task } from '../../hooks/useKanban'
import { useDeleteBacklogTask } from '../../hooks/useBacklog'

const PRIORITY_STYLES: Record<string, string> = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-red-100 text-red-700',
}

const PRIORITY_LABELS: Record<string, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
}

interface TaskRowProps {
  task: Task
  projectId: string | null
  onEdit: (task: Task) => void
}

export function TaskRow({ task, projectId, onEdit }: TaskRowProps) {
  const [confirming, setConfirming] = useState(false)
  const { mutate: deleteTask, isPending: deleting } = useDeleteBacklogTask(projectId)

  const isOverdue =
    task.dueDate != null &&
    task.status !== 'done' &&
    new Date(task.dueDate) < new Date()

  function handleDelete() {
    deleteTask(task.id, { onSuccess: () => setConfirming(false) })
  }

  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors ${
        isOverdue ? 'border-l-2 border-red-400' : ''
      }`}
    >
      {/* Título */}
      <span className="flex-1 text-sm text-gray-800 truncate">
        {task.title}
        {isOverdue && (
          <span className="ml-2 text-xs text-red-500 font-medium">Atrasada</span>
        )}
      </span>

      {/* Badge de prioridade */}
      <span
        className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${
          PRIORITY_STYLES[task.priority] ?? PRIORITY_STYLES.medium
        }`}
      >
        {PRIORITY_LABELS[task.priority] ?? task.priority}
      </span>

      {/* Responsável */}
      <span className="shrink-0 text-xs text-gray-500 w-24 truncate text-right">
        {task.assignee?.name ?? '—'}
      </span>

      {/* Data de vencimento */}
      <span
        className={`shrink-0 text-xs w-20 text-right ${
          isOverdue ? 'text-red-500 font-medium' : 'text-gray-400'
        }`}
      >
        {task.dueDate
          ? new Date(task.dueDate).toLocaleDateString('pt-BR')
          : '—'}
      </span>

      {/* Ações — visíveis no hover */}
      <div className="shrink-0 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => onEdit(task)}
          className="text-xs text-blue-600 hover:underline"
        >
          Editar
        </button>

        {confirming ? (
          <>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="text-xs text-red-600 font-medium hover:underline disabled:opacity-60"
            >
              {deleting ? '...' : 'Confirmar'}
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="text-xs text-gray-400 hover:underline"
            >
              Cancelar
            </button>
          </>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="text-xs text-red-500 hover:underline"
          >
            Deletar
          </button>
        )}
      </div>
    </div>
  )
}
