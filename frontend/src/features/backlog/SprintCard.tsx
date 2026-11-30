import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useUpdateSprint, type Sprint } from '../../hooks/useSprints'
import { useAuthStore } from '../../store/authStore'
import type { Task } from '../../hooks/useKanban'
import { TaskRow } from './TaskRow'
import { SprintFormModal } from './SprintFormModal'
import { SprintDeleteModal } from './SprintDeleteModal'
import { TaskModal } from '../kanban/TaskModal'
import { Icon } from '../../components/ui/Icon'
import { button } from '../../components/ui/styles'
import { formatShortDate } from '../../lib/taskMeta'
import { describeDeadline } from '../../lib/sprint'
import { toast } from '../../store/toastStore'

export const SPRINT_STATUS_META: Record<Sprint['status'], { label: string; badge: string; dot: string }> = {
  PLANNED: { label: 'Planejada', badge: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  IN_PROGRESS: { label: 'Em andamento', badge: 'bg-brand-50 text-brand-700', dot: 'bg-emerald-500' },
  DONE: { label: 'Concluída', badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
}

interface SprintCardProps {
  sprint: Sprint
  tasks: Task[]
  projectId: string
}

export function SprintCard({ sprint, tasks, projectId }: SprintCardProps) {
  // Expandida por padrão, exceto sprints concluídas
  const [expanded, setExpanded] = useState(sprint.status !== 'DONE')
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showTaskModal, setShowTaskModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)
  const bodyId = useId()

  const user = useAuthStore((s) => s.user)
  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER'

  const queryClient = useQueryClient()
  const { mutate: updateSprint, isPending: starting } = useUpdateSprint()

  function handleStartSprint() {
    updateSprint(
      { id: sprint.id, projectId, status: 'IN_PROGRESS' },
      {
        onSuccess: () => {
          // Sincronização em cascata: backlog, kanban e fat-get do projeto
          queryClient.invalidateQueries({ queryKey: ['sprints', projectId] })
          queryClient.invalidateQueries({ queryKey: ['project', projectId] })
          queryClient.invalidateQueries({ queryKey: ['kanban', projectId] })
          toast.success(`${sprint.name} iniciada`)
        },
        onError: (err: any) => {
          toast.error(
            err.response?.status === 409
              ? 'Já existe uma sprint em andamento neste projeto.'
              : err.response?.data?.message ?? 'Erro ao iniciar sprint.'
          )
        },
      }
    )
  }

  function openTask(task?: Task) {
    setEditingTask(task)
    setShowTaskModal(true)
  }

  function handleCloseTaskModal() {
    setShowTaskModal(false)
    setEditingTask(undefined)
  }

  const meta = SPRINT_STATUS_META[sprint.status]
  const done = tasks.filter((t) => t.status === 'done').length
  const donePct = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100)
  const period =
    sprint.startDate || sprint.endDate
      ? `${sprint.startDate ? formatShortDate(sprint.startDate) : '—'} → ${
          sprint.endDate ? formatShortDate(sprint.endDate) : '—'
        }`
      : 'Sem datas definidas'
  const deadline = sprint.status === 'IN_PROGRESS' ? describeDeadline(sprint.endDate) : null

  return (
    <>
      <section
        className={`overflow-hidden rounded-xl border bg-white shadow-card ${
          sprint.status === 'IN_PROGRESS' ? 'border-brand-200 ring-1 ring-brand-100' : 'border-slate-200'
        }`}
      >
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            aria-expanded={expanded}
            aria-controls={bodyId}
          >
            <Icon
              name="chevronDown"
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? '' : '-rotate-90'}`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-sm font-bold text-slate-900">{sprint.name}</h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                  {meta.label}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {period}
                {deadline && <span className="font-medium text-slate-700"> • {deadline}</span>}
              </p>
            </div>
          </button>

          {/* Progresso */}
          <div className="flex w-32 shrink-0 flex-col gap-1">
            <span className="text-right text-[11px] font-medium tabular-nums text-slate-500">
              {done}/{tasks.length} concluídas
            </span>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label={`Progresso de ${sprint.name}`}
              aria-valuenow={donePct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${donePct}%` }} />
            </div>
          </div>

          {canManage && (
            <div className="flex shrink-0 items-center gap-1">
              {sprint.status === 'PLANNED' && (
                <button type="button" onClick={handleStartSprint} disabled={starting} className={button.sm.primary}>
                  {starting ? 'Iniciando…' : 'Iniciar'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className={button.icon}
                aria-label={`Editar ${sprint.name}`}
              >
                <Icon name="pencil" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className={button.iconDanger}
                aria-label={`Excluir ${sprint.name}`}
              >
                <Icon name="trash" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Tarefas */}
        {expanded && (
          <div id={bodyId} className="border-t border-slate-100">
            {tasks.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400">Nenhuma tarefa nesta sprint.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <TaskRow key={task.id} task={task} projectId={projectId} onEdit={openTask} />
                ))}
              </ul>
            )}
            <div className="border-t border-slate-100 px-4 py-2">
              <button type="button" onClick={() => openTask()} className={button.link}>
                <Icon name="plus" className="h-3.5 w-3.5" strokeWidth={2.5} />
                Nova tarefa nesta sprint
              </button>
            </div>
          </div>
        )}
      </section>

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
