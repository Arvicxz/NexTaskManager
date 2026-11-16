import { useState } from 'react'
import { KanbanBoard } from './KanbanBoard'
import { TaskModal } from './TaskModal'
import type { Task } from '../../hooks/useKanban'
import { useSprints } from '../../hooks/useSprints'
import { useProjectStore } from '../../store/projectStore'

export default function KanbanPage() {
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)
  const { activeProjectId } = useProjectStore()
  const { data: sprints } = useSprints(activeProjectId)
  const activeSprint = sprints?.find((s) => s.status === 'IN_PROGRESS')

  function handleCreateTask() {
    setEditingTask(undefined)
    setTaskModalOpen(true)
  }

  function handleEditTask(task: Task) {
    setEditingTask(task)
    setTaskModalOpen(true)
  }

  function handleCloseModal() {
    setTaskModalOpen(false)
    setEditingTask(undefined)
  }

  return (
    <div className="h-full flex flex-col">
      <KanbanBoard onCreateTask={handleCreateTask} onEditTask={handleEditTask} />
      <TaskModal
        open={taskModalOpen}
        onClose={handleCloseModal}
        task={editingTask}
        defaultSprintId={activeSprint?.id}
      />
    </div>
  )
}
