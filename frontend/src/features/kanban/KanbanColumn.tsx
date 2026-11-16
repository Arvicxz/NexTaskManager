import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Task, TaskStatus } from '../../hooks/useKanban'
import { TaskCard } from './TaskCard'

interface KanbanColumnProps {
  status: TaskStatus
  label: string
  tasks: Task[]
  projectId: string
  sprintId: string
  onEditTask: (task: Task) => void
}

export function KanbanColumn({
  status,
  label,
  tasks,
  projectId,
  sprintId,
  onEditTask,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col w-64 shrink-0 rounded-xl transition-colors ${
        isOver ? 'bg-blue-50' : 'bg-gray-100'
      }`}
    >
      {/* Header da coluna */}
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-sm font-semibold text-gray-700">{label}</span>
        <span className="text-xs text-gray-400 bg-white rounded-full px-2 py-0.5">
          {tasks.length}
        </span>
      </div>

      {/* Cards */}
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-col gap-2 p-2 min-h-24 flex-1">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              projectId={projectId}
              sprintId={sprintId}
              onEdit={() => onEditTask(task)}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  )
}
