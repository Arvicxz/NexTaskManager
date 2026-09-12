import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task } from '../../hooks/useKanban'
import { useDeleteTask } from '../../hooks/useKanban'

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

interface TaskCardProps {
  task: Task
  projectId: string
  sprintId: string
  onEdit: () => void
}

export function TaskCard({ task, projectId, sprintId, onEdit }: TaskCardProps) {
  const [confirming, setConfirming] = useState(false)
  const { mutate: deleteTask, isPending: deleting } = useDeleteTask()

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const isOverdue =
    task.dueDate &&
    task.status !== 'done' &&
    new Date(task.dueDate) < new Date()

  function handleDelete() {
    deleteTask(
      { id: task.id, projectId, sprintId },
      { onSuccess: () => setConfirming(false) }
    )
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-white rounded-lg p-3 shadow-sm border cursor-grab active:cursor-grabbing select-none group ${
        isOverdue ? 'border-red-300' : 'border-gray-200'
      }`}
    >
      {/* Handle de drag + título */}
      <div {...attributes} {...listeners} className="mb-2">
        <p className="text-sm font-medium text-gray-800 leading-snug">{task.title}</p>
      </div>

      {/* Badge de prioridade */}
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            PRIORITY_STYLES[task.priority] ?? PRIORITY_STYLES.medium
          }`}
        >
          {PRIORITY_LABELS[task.priority] ?? task.priority}
        </span>

        {/* Responsável */}
        {task.assignee && (
          <span className="text-xs text-gray-500 truncate max-w-24">
            {task.assignee.name}
          </span>
        )}

        {/* Data de vencimento */}
        {task.dueDate && (
          <span
            className={`text-xs ml-auto ${isOverdue ? 'text-red-500 font-medium' : 'text-gray-400'}`}
          >
            {new Date(task.dueDate).toLocaleDateString('pt-BR')}
          </span>
        )}
      </div>

      {/* Ações — visíveis no hover */}
      <div className="flex items-center gap-2 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={onEdit}
          className="text-xs text-blue-600 hover:underline"
        >
          Editar
        </button>

        {confirming ? (
          <div className="flex items-center gap-1 ml-auto">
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
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="text-xs text-red-500 hover:underline ml-auto"
          >
            Deletar
          </button>
        )}
      </div>
    </div>
  )
}
