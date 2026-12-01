import { useState } from 'react'
import { KanbanBoard } from './KanbanBoard'
import { TaskModal } from './TaskModal'
import type { Task } from '../../hooks/useKanban'
import { useSprints } from '../../hooks/useSprints'
import { useProjectStore } from '../../store/projectStore'

/** Página do Kanban: quadro + modal de criar/editar tarefa. */
export default function KanbanPage() {
  // Controle do modal e da tarefa em edição
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)
  // Projeto ativo e sua sprint em andamento
  const { activeProjectId } = useProjectStore()
  const { data: sprints } = useSprints(activeProjectId)
  const activeSprint = sprints?.find((s) => s.status === 'IN_PROGRESS')

  // Abre o modal vazio para criar tarefa
  function handleCreateTask() {
    setEditingTask(undefined)
    setTaskModalOpen(true)
  }

  // Abre o modal com a tarefa para edição
  function handleEditTask(task: Task) {
    setEditingTask(task)
    setTaskModalOpen(true)
  }

  // Fecha o modal e limpa a edição
  function handleCloseModal() {
    setTaskModalOpen(false)
    setEditingTask(undefined)
  }

  return (
    <>
      <KanbanBoard onCreateTask={handleCreateTask} onEditTask={handleEditTask} />
      {/* Nova tarefa entra por padrão na sprint ativa */}
      <TaskModal
        open={taskModalOpen}
        onClose={handleCloseModal}
        task={editingTask}
        defaultSprintId={activeSprint?.id}
      />
    </>
  )
}
