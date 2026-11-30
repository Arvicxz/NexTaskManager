import { useState } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'
import { useBacklog } from '../../hooks/useBacklog'
import { SprintCard } from './SprintCard'
import { TaskRow } from './TaskRow'
import { SprintFormModal } from './SprintFormModal'
import { TaskModal } from '../kanban/TaskModal'
import { EmptyState } from '../../components/EmptyState'
import type { Task } from '../../hooks/useKanban'

export default function BacklogPage() {
  const { activeProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)

  const [showSprintModal, setShowSprintModal] = useState(false)
  const [showTaskModal, setShowTaskModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)

  const { sprints, tasksBySprintId, isLoading } = useBacklog(activeProjectId)

  const isAdmin = user?.role === 'ADMIN'
  const isManager = user?.role === 'MANAGER'
  const canManage = isAdmin || isManager

  // Tarefas sem sprint — seção "Backlog"
  const unassignedTasks = tasksBySprintId['__backlog__'] ?? []

  function handleEditTask(task: Task) {
    setEditingTask(task)
    setShowTaskModal(true)
  }

  function handleNewBacklogTask() {
    setEditingTask(undefined)
    setShowTaskModal(true)
  }

  function handleCloseTaskModal() {
    setShowTaskModal(false)
    setEditingTask(undefined)
  }

  // Sem projeto selecionado
  if (!activeProjectId) {
    return (
      <EmptyState
        title="Nenhum projeto selecionado"
        message="Selecione um projeto na barra lateral para ver o backlog."
      />
    )
  }

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-gray-100 animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-6 p-6 max-w-4xl mx-auto w-full">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            Planeje as sprints e distribua as tarefas que ainda não têm sprint.
          </p>
          {canManage && (
            <button
              onClick={() => setShowSprintModal(true)}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              + Nova Sprint
            </button>
          )}
        </div>

        {/* Sprints */}
        {sprints.length === 0 && unassignedTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 py-12 text-center">
            <p className="text-gray-400 text-sm">Nenhuma sprint criada ainda.</p>
            {canManage && (
              <button
                onClick={() => setShowSprintModal(true)}
                className="mt-3 text-sm text-blue-600 hover:underline font-medium"
              >
                Criar primeira sprint
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {sprints.map((sprint) => (
              <SprintCard
                key={sprint.id}
                sprint={sprint}
                tasks={tasksBySprintId[sprint.id] ?? []}
                projectId={activeProjectId}
              />
            ))}
          </div>
        )}

        {/* Seção Backlog — tarefas sem sprint */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-gray-800">Backlog</span>
              <span className="text-xs text-gray-400 font-medium">
                {unassignedTasks.length}{' '}
                {unassignedTasks.length === 1 ? 'tarefa' : 'tarefas'}
              </span>
            </div>
          </div>

          <div className="divide-y divide-gray-100">
            {unassignedTasks.length === 0 ? (
              <p className="px-4 py-3 text-sm text-gray-400">
                Nenhuma tarefa sem sprint.
              </p>
            ) : (
              unassignedTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  projectId={activeProjectId}
                  onEdit={handleEditTask}
                />
              ))
            )}

            <div className="px-4 py-2">
              <button
                onClick={handleNewBacklogTask}
                className="text-xs text-blue-600 hover:underline font-medium"
              >
                + Nova tarefa
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modais */}
      {activeProjectId && (
        <SprintFormModal
          open={showSprintModal}
          onClose={() => setShowSprintModal(false)}
          projectId={activeProjectId}
        />
      )}

      <TaskModal
        open={showTaskModal}
        onClose={handleCloseTaskModal}
        task={editingTask}
      />
    </>
  )
}
