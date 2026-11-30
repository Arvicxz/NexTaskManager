import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Task, TaskStatus } from '../../hooks/useKanban'
import { STATUS_META } from '../../lib/taskMeta'
import { SortableTaskCard } from './TaskCard'

interface KanbanColumnProps {
  status: TaskStatus
  /** Tarefas visíveis (após busca/filtro). */
  tasks: Task[]
  /** Total da coluna sem filtro — exibido quando há filtro ativo. */
  totalCount: number
  projectId: string
  sprintId: string
  onEditTask: (task: Task) => void
}

export function KanbanColumn({
  status,
  tasks,
  totalCount,
  projectId,
  sprintId,
  onEditTask,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const meta = STATUS_META[status]
  const filtered = tasks.length !== totalCount

  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label}: ${totalCount} ${totalCount === 1 ? 'tarefa' : 'tarefas'}`}
      className={`flex min-h-[260px] flex-col rounded-xl border p-3 transition-colors ${
        isOver ? 'border-brand-200 bg-brand-50/60 ring-2 ring-brand-500/30' : 'border-slate-200 bg-slate-100/70'
      }`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">{meta.label}</h3>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
          {filtered ? `${tasks.length}/${totalCount}` : totalCount}
        </span>
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">
              {filtered ? 'Nenhuma tarefa corresponde ao filtro' : 'Arraste uma tarefa para cá'}
            </div>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                projectId={projectId}
                sprintId={sprintId}
                onEdit={() => onEditTask(task)}
              />
            ))
          )}
        </div>
      </SortableContext>
    </section>
  )
}
