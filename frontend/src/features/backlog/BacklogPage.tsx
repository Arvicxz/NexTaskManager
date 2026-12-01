import { useState } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'
import { useBacklog } from '../../hooks/useBacklog'
import { SprintCard } from './SprintCard'
import { TaskRow } from './TaskRow'
import { SprintFormModal } from './SprintFormModal'
import { TaskModal } from '../kanban/TaskModal'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/ui/Icon'
import { button } from '../../components/ui/styles'
import type { Task } from '../../hooks/useKanban'

/** Página do backlog: sprints do projeto e tarefas sem sprint. */
export default function BacklogPage() {
  // Projeto ativo e usuário logado
  const { activeProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)

  // Controle dos modais de sprint e de tarefa
  const [showSprintModal, setShowSprintModal] = useState(false)
  const [showTaskModal, setShowTaskModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)

  // Sprints e tarefas agrupadas por sprint
  const { sprints, tasksBySprintId, isLoading } = useBacklog(activeProjectId)

  // Regra: só ADMIN e MANAGER criam sprints
  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER'

  // Tarefas sem sprint — seção "Backlog"
  const unassignedTasks = tasksBySprintId['__backlog__'] ?? []

  // Abre o modal de tarefa (sem tarefa = criar)
  function openTask(task?: Task) {
    setEditingTask(task)
    setShowTaskModal(true)
  }

  // Fecha o modal de tarefa e limpa a edição
  function handleCloseTaskModal() {
    setShowTaskModal(false)
    setEditingTask(undefined)
  }

  // Sem projeto selecionado: mostra aviso
  if (!activeProjectId) {
    return (
      <EmptyState
        icon="backlog"
        title="Nenhum projeto selecionado"
        message="Escolha um projeto na barra lateral para ver o backlog."
      />
    )
  }

  // Carregando: mostra blocos de esqueleto
  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
    )
  }

  // Contagens para o resumo do topo
  const activeCount = sprints.filter((s) => s.status === 'IN_PROGRESS').length
  const plannedCount = sprints.filter((s) => s.status === 'PLANNED').length

  return (
    <>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
        {/* Resumo + ações */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              Planeje as sprints e distribua as tarefas que ainda não têm sprint.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {sprints.length} {sprints.length === 1 ? 'sprint' : 'sprints'} • {activeCount} em andamento •{' '}
              {plannedCount} {plannedCount === 1 ? 'planejada' : 'planejadas'} • {unassignedTasks.length} sem sprint
            </p>
          </div>
          {/* Botão de nova sprint (só gestores) */}
          {canManage && (
            <button type="button" onClick={() => setShowSprintModal(true)} className={button.primary}>
              <Icon name="plus" className="h-4 w-4" strokeWidth={2.5} />
              Nova sprint
            </button>
          )}
        </div>

        {/* Sprints */}
        <div className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sprints</h2>
          {/* Sem sprints: estado vazio; senão, um card por sprint */}
          {sprints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">Nenhuma sprint criada ainda</p>
              <p className="mt-1 text-xs text-slate-500">
                {canManage
                  ? 'Crie a primeira sprint para começar a planejar as entregas.'
                  : 'Um gerente do projeto pode criar a primeira sprint.'}
              </p>
              {canManage && (
                <button type="button" onClick={() => setShowSprintModal(true)} className={`${button.link} mt-4`}>
                  Criar primeira sprint
                </button>
              )}
            </div>
          ) : (
            sprints.map((sprint) => (
              <SprintCard
                key={sprint.id}
                sprint={sprint}
                tasks={tasksBySprintId[sprint.id] ?? []}
                projectId={activeProjectId}
              />
            ))
          )}
        </div>

        {/* Backlog — tarefas sem sprint */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
          {/* Cabeçalho com total de tarefas */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Product backlog</h2>
              <p className="text-xs text-slate-500">Tarefas sem sprint, prontas para serem planejadas</p>
            </div>
            <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700">
              {unassignedTasks.length} {unassignedTasks.length === 1 ? 'tarefa' : 'tarefas'}
            </span>
          </div>

          {/* Lista de tarefas sem sprint */}
          {unassignedTasks.length === 0 ? (
            <p className="px-4 py-4 text-sm text-slate-400">
              Nenhuma tarefa sem sprint. Tudo o que foi criado já está planejado.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {unassignedTasks.map((task) => (
                <TaskRow key={task.id} task={task} projectId={activeProjectId} onEdit={openTask} />
              ))}
            </ul>
          )}

          {/* Criar tarefa direto no backlog */}
          <div className="border-t border-slate-100 px-4 py-2">
            <button type="button" onClick={() => openTask()} className={button.link}>
              <Icon name="plus" className="h-3.5 w-3.5" strokeWidth={2.5} />
              Nova tarefa no backlog
            </button>
          </div>
        </section>
      </div>

      {/* Modal de nova sprint */}
      <SprintFormModal
        open={showSprintModal}
        onClose={() => setShowSprintModal(false)}
        projectId={activeProjectId}
      />

      {/* Modal de tarefa (sem sprint padrão) */}
      <TaskModal open={showTaskModal} onClose={handleCloseTaskModal} task={editingTask} />
    </>
  )
}
