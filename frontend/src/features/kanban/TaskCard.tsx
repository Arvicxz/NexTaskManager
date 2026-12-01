import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task } from '../../hooks/useKanban'
import { useDeleteTask } from '../../hooks/useKanban'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { PRIORITY_META, formatShortDate, isOverdue } from '../../lib/taskMeta'
import { toast } from '../../store/toastStore'

// Props do card visual
interface TaskCardViewProps {
  task: Task
  /** Ações ficam ocultas na cópia que acompanha o cursor durante o arraste. */
  overlay?: boolean
  onEdit?: () => void
  onDelete?: () => void
  deleting?: boolean
}

/** Aparência do card. Não sabe nada de drag & drop. */
export function TaskCardView({ task, overlay, onEdit, onDelete, deleting }: TaskCardViewProps) {
  // Mostra a confirmação de exclusão no rodapé
  const [confirming, setConfirming] = useState(false)
  // Tarefa com prazo vencido
  const overdue = isOverdue(task)
  // Rótulo e cor da prioridade
  const priority = PRIORITY_META[task.priority]

  return (
    <article
      className={`group rounded-xl border bg-white p-3.5 shadow-card transition-shadow ${
        overdue ? 'border-rose-200 ring-1 ring-rose-100' : 'border-slate-200'
      } ${overlay ? 'rotate-1 cursor-grabbing shadow-raised' : 'hover:border-brand-200 hover:shadow-md'}`}
    >
      {/* Selos + ações */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${priority.badge}`}>
            {priority.label}
          </span>
          {/* Selo de atrasada */}
          {overdue && (
            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
              Atrasada
            </span>
          )}
        </div>
        {/* Editar/excluir: ocultos no overlay e durante a confirmação */}
        {!overlay && !confirming && (
          <div className="flex items-center gap-0.5 transition-opacity lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-600"
              aria-label={`Editar "${task.title}"`}
            >
              <Icon name="pencil" className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              aria-label={`Excluir "${task.title}"`}
            >
              <Icon name="trash" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Título — clicar abre a edição */}
      <h4 className="text-sm font-medium leading-snug text-slate-800">
        {overlay ? (
          task.title
        ) : (
          <button type="button" onClick={onEdit} className="text-left hover:text-brand-700">
            {task.title}
          </button>
        )}
      </h4>
      {/* Descrição resumida em até 2 linhas */}
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{task.description}</p>
      )}

      {/* Rodapé: prazo + responsável, ou confirmação de exclusão */}
      {confirming ? (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <span className="text-xs font-medium text-slate-600">Excluir tarefa?</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onDelete?.()}
              disabled={deleting}
              className="rounded-md bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'Excluindo…' : 'Excluir'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
          {/* Prazo (vermelho se atrasada) */}
          {task.dueDate ? (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                overdue ? 'text-rose-600' : 'text-slate-500'
              }`}
            >
              <Icon name="calendar" className="h-3.5 w-3.5" />
              <span className="sr-only">Prazo:</span>
              {formatShortDate(task.dueDate)}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">Sem prazo</span>
          )}
          {/* Avatar do responsável ou marcador vazio */}
          {task.assignee ? (
            <Avatar name={task.assignee.name} size="xs" />
          ) : (
            <span
              className="h-6 w-6 rounded-full border border-dashed border-slate-300"
              title="Sem responsável"
            >
              <span className="sr-only">Sem responsável</span>
            </span>
          )}
        </div>
      )}
    </article>
  )
}

// Props do card arrastável
interface SortableTaskCardProps {
  task: Task
  projectId: string
  sprintId: string
  onEdit: () => void
}

/** Card arrastável. O drag começa após 5px de movimento, então cliques nos botões funcionam. */
export function SortableTaskCard({ task, projectId, sprintId, onEdit }: SortableTaskCardProps) {
  // Mutação de exclusão da tarefa
  const { mutate: deleteTask, isPending: deleting } = useDeleteTask()
  // Liga o card ao dnd-kit (eventos, posição e estado de arraste)
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })

  // Exclui a tarefa e avisa o resultado
  function handleDelete() {
    deleteTask(
      { id: task.id, projectId, sprintId },
      {
        onSuccess: () => toast.success('Tarefa excluída'),
        onError: (err: any) =>
          toast.error(err.response?.data?.message ?? 'Não foi possível excluir a tarefa'),
      }
    )
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`cursor-grab select-none active:cursor-grabbing ${isDragging ? 'opacity-40' : ''}`}
      {...listeners}
    >
      {/* Card original fica translúcido enquanto é arrastado */}
      <TaskCardView task={task} onEdit={onEdit} onDelete={handleDelete} deleting={deleting} />
    </div>
  )
}
