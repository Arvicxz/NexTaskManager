import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useUpdateSprint, type Sprint } from '../../hooks/useSprints'
import { useAuthStore } from '../../store/authStore'
import type { Task } from '../../hooks/useKanban'
import { TaskRow } from './TaskRow'
import { SprintFormModal } from './SprintFormModal'
import { SprintDeleteModal } from './SprintDeleteModal'
import { TaskModal } from '../kanban/TaskModal'

const STATUS_BADGE: Record<Sprint['status'], string> = {
  PLANNED: 'bg-gray-100 text-gray-600',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  DONE: 'bg-green-100 text-green-700',
}

const STATUS_LABEL: Record<Sprint['status'], string> = {
  PLANNED: 'Planejada',
  IN_PROGRESS: 'Em andamento',
  DONE: 'Concluída',
}

interface SprintCardProps {
  sprint: Sprint
  tasks: Task[]
  projectId: string
}

export function SprintCard({ sprint, tasks, projectId }: SprintCardProps) {
  // Expandido por padrão se IN_PROGRESS, colapsado se DONE
  const [expanded, setExpanded] = useState(sprint.status !== 'DONE')
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showTaskModal, setShowTaskModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)
  const [startError, setStartError] = useState('')

  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.role === 'ADMIN'
  const isManager = user?.role === 'MANAGER'
  const canManage = isAdmin || isManager

  const queryClient = useQueryClient()
  const { mutate: updateSprint, isPending: starting } = useUpdateSprint()

  function handleStartSprint() {
    setStartError('')
    updateSprint(
      { id: sprint.id, projectId, status: 'IN_PROGRESS' },
      {
        onSuccess: () => {
          // Sincronização em cascata: backlog, kanban e fat-get do projeto
          queryClient.invalidateQueries({ queryKey: ['sprints', projectId] })
          queryClient.invalidateQueries({ queryKey: ['project', projectId] })
          queryClient.invalidateQueries({ queryKey: ['kanban', projectId] })
        },
        onError: (err: any) => {
          if (err.response?.status === 409) {
            setStartError('Já existe uma sprint em andamento neste projeto.')
          } else {
            setStartError(err.response?.data?.message ?? 'Erro ao iniciar sprint.')
          }
        },
      }
    )
  }

  function handleEditTask(task: Task) {
    setEditingTask(task)
    setShowTaskModal(true)
  }

  function handleNewTask() {
    setEditingTask(undefined)
    setShowTaskModal(true)
  }

  function handleCloseTaskModal() {
    setShowTaskModal(false)
    setEditingTask(undefined)
  }

  // Formatação de datas
  function formatDate(iso: string | null) {
    if (!iso) return null
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  const startStr = formatDate(sprint.startDate)
  const endStr = formatDate(sprint.endDate)
  const periodStr =
    startStr && endStr
      ? `${startStr} → ${endStr}`
      : startStr
      ? `Início: ${startStr}`
      : endStr
      ? `Término: ${endStr}`
      : null

  return (
    <>
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-gray-200">
          {/* Toggle expand */}
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-gray-400 hover:text-gray-600 transition-colors text-sm w-4 shrink-0"
            aria-label={expanded ? 'Colapsar sprint' : 'Expandir sprint'}
          >
            {expanded ? '▾' : '▸'}
          </button>

          {/* Nome e período */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-gray-800 truncate">
                {sprint.name}
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  STATUS_BADGE[sprint.status]
                }`}
              >
                {STATUS_LABEL[sprint.status]}
              </span>
            </div>
            {periodStr && (
              <p className="text-xs text-gray-400 mt-0.5">{periodStr}</p>
            )}
          </div>

          {/* Contagem de tarefas */}
          <span className="shrink-0 text-xs text-gray-400 font-medium">
            {tasks.length} {tasks.length === 1 ? 'tarefa' : 'tarefas'}
          </span>

          {/* Botões de ação */}
          <div className="shrink-0 flex items-center gap-2">
            {sprint.status === 'PLANNED' && canManage && (
              <button
                onClick={handleStartSprint}
                disabled={starting}
                className="text-xs px-3 py-1 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {starting ? 'Iniciando...' : 'Iniciar Sprint'}
              </button>
            )}

            {canManage && (
              <button
                onClick={() => setShowEditModal(true)}
                className="text-xs text-gray-500 hover:text-gray-700 hover:underline"
              >
                Editar
              </button>
            )}

            {canManage && (
              <button
                onClick={() => setShowDeleteModal(true)}
                className="text-xs text-red-500 hover:text-red-700 hover:underline"
              >
                Deletar
              </button>
            )}
          </div>
        </div>

        {/* Mensagem de erro ao iniciar sprint */}
        {startError && (
          <div className="px-4 py-2 bg-red-50 border-b border-red-100">
            <p className="text-xs text-red-600">{startError}</p>
          </div>
        )}

        {/* Body expansível */}
        {expanded && (
          <div className="divide-y divide-gray-100">
            {tasks.length === 0 ? (
              <p className="px-4 py-3 text-sm text-gray-400">
                Nenhuma tarefa nesta sprint.
              </p>
            ) : (
              tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  projectId={projectId}
                  onEdit={handleEditTask}
                />
              ))
            )}

            {/* Rodapé: botão nova tarefa */}
            <div className="px-4 py-2">
              <button
                onClick={handleNewTask}
                className="text-xs text-blue-600 hover:underline font-medium"
              >
                + Nova tarefa
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modais */}
      <SprintFormModal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        projectId={projectId}
        sprint={sprint}
      />

      <SprintDeleteModal
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        sprint={sprint}
        taskCount={tasks.length}
        projectId={projectId}
      />

      {showTaskModal && (
        <TaskModal
          open={showTaskModal}
          onClose={handleCloseTaskModal}
          task={editingTask}
          defaultSprintId={sprint.id}
        />
      )}
    </>
  )
}
