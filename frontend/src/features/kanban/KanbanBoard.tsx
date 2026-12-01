import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'
import { useSprints, useCreateSprint, useUpdateSprint } from '../../hooks/useSprints'
import {
  useKanban,
  useUpdateTaskStatus,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../../hooks/useKanban'
import { KanbanColumn } from './KanbanColumn'
import { TaskCardView } from './TaskCard'
import { EmptyState } from '../../components/EmptyState'
import { LoadingSpinner } from '../../components/LoadingSpinner'
import { Icon } from '../../components/ui/Icon'
import { PRIORITY_META, STATUS_META } from '../../lib/taskMeta'
import { toast } from '../../store/toastStore'

// Colunas do quadro, na ordem em que aparecem
const COLUMNS: TaskStatus[] = ['todo', 'doing', 'testing', 'review', 'done']

// Estilo comum dos campos de busca e filtro
const inputClass =
  'rounded-lg border border-slate-200 bg-white py-1.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20'

// Props: callbacks para abrir o modal de criar ou editar tarefa
interface KanbanBoardProps {
  onCreateTask: () => void
  onEditTask: (task: Task) => void
}

/** Quadro Kanban da sprint ativa, com busca, filtro e arrastar e soltar. */
export function KanbanBoard({ onCreateTask, onEditTask }: KanbanBoardProps) {
  // Projeto selecionado e usuário logado
  const { activeProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)
  // Regra: só ADMIN e MANAGER gerenciam sprints
  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER'

  // Tarefa sendo arrastada (mostrada no overlay)
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null)
  // Texto da busca
  const [query, setQuery] = useState('')
  // Filtro de prioridade
  const [priority, setPriority] = useState<TaskPriority | 'all'>('all')
  // Mostra a confirmação de encerrar sprint
  const [confirmingClose, setConfirmingClose] = useState(false)

  // Sprints do projeto e mutações de sprint/tarefa
  const { data: sprintsData, isLoading: loadingSprints } = useSprints(activeProjectId)
  const { mutate: createSprint, isPending: creatingSprint } = useCreateSprint()
  const { mutate: updateSprint, isPending: updatingSprint } = useUpdateSprint()
  const { mutate: updateTaskStatus } = useUpdateTaskStatus()

  // Sprint em andamento e sprints planejadas
  const activeSprint = sprintsData?.find((s) => s.status === 'IN_PROGRESS') ?? null
  const plannedSprints = sprintsData?.filter((s) => s.status === 'PLANNED') ?? []

  // Busca as tarefas da sprint ativa
  const { data: kanbanData, isLoading: loadingTasks } = useKanban(
    activeProjectId,
    activeSprint?.id ?? null
  )
  const tasks = useMemo(() => kanbanData?.tasks ?? [], [kanbanData])

  // Aplica busca (título, descrição, responsável) e filtro de prioridade
  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter((t) => {
      const matchesQuery =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.assignee?.name.toLowerCase().includes(q)
      return matchesQuery && (priority === 'all' || t.priority === priority)
    })
  }, [tasks, query, priority])

  // Arraste só começa após mover 5px (evita conflito com clique)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  // Sem projeto selecionado: mostra aviso
  if (!activeProjectId) {
    return (
      <EmptyState
        title="Nenhum projeto selecionado"
        message="Escolha um projeto na barra lateral para ver o quadro."
      />
    )
  }

  // Aguarda carregar as sprints
  if (loadingSprints) return <LoadingSpinner />

  // Sem sprint ativa — oferece criar ou iniciar uma sprint
  if (!activeSprint) {
    // Próxima sprint planejada que pode ser iniciada
    const nextPlanned = plannedSprints[0]
    return (
      <EmptyState
        icon="calendar"
        title="Nenhuma sprint em andamento"
        message={
          canManage
            ? 'Crie uma sprint ou inicie uma planejada para abrir o quadro.'
            : 'Peça a um gerente do projeto para iniciar uma sprint.'
        }
        action={
          canManage && (
            <div className="flex flex-wrap justify-center gap-2">
              {/* Cria uma nova sprint com nome numerado */}
              <button
                type="button"
                onClick={() =>
                  createSprint(
                    { name: `Sprint ${(sprintsData?.length ?? 0) + 1}`, projectId: activeProjectId },
                    { onError: () => toast.error('Não foi possível criar a sprint') }
                  )
                }
                disabled={creatingSprint}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-card hover:bg-brand-700 disabled:opacity-60"
              >
                {creatingSprint ? 'Criando…' : 'Nova sprint'}
              </button>
              {/* Inicia a próxima sprint planejada, se houver */}
              {nextPlanned && (
                <button
                  type="button"
                  onClick={() =>
                    updateSprint(
                      { id: nextPlanned.id, projectId: activeProjectId, status: 'IN_PROGRESS' },
                      {
                        onSuccess: () => toast.success(`${nextPlanned.name} iniciada`),
                        onError: () => toast.error('Não foi possível iniciar a sprint'),
                      }
                    )
                  }
                  disabled={updatingSprint}
                  className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-60"
                >
                  {updatingSprint ? 'Iniciando…' : `Iniciar ${nextPlanned.name}`}
                </button>
              )}
            </div>
          )
        }
      />
    )
  }

  // Daqui em diante a sprint ativa existe
  const sprintId = activeSprint.id

  // Início do arraste: guarda a tarefa para o overlay
  function handleDragStart(event: DragStartEvent) {
    setActiveDragTask(tasks.find((t) => t.id === event.active.id) ?? null)
  }

  // Fim do arraste: move a tarefa para a coluna de destino
  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveDragTask(null)
    // Soltou fora de qualquer coluna: não faz nada
    if (!over) return

    // O alvo pode ser a coluna (área vazia) ou outro card — nesse caso, a coluna dele
    const overId = String(over.id)
    const targetStatus = COLUMNS.includes(overId as TaskStatus)
      ? (overId as TaskStatus)
      : tasks.find((t) => t.id === overId)?.status
    const task = tasks.find((t) => t.id === active.id)
    // Ignora se não achou a tarefa ou se ficou na mesma coluna
    if (!task || !targetStatus || task.status === targetStatus) return

    // Salva o novo status e avisa o resultado
    updateTaskStatus(
      { id: task.id, status: targetStatus, projectId: activeProjectId!, sprintId },
      {
        onSuccess: () => toast.success(`Movida para "${STATUS_META[targetStatus].label}"`),
        onError: (err: any) =>
          toast.error(err.response?.data?.message ?? 'Não foi possível mover a tarefa'),
      }
    )
  }

  // Encerra a sprint ativa (status DONE)
  function handleCloseSprint() {
    updateSprint(
      { id: sprintId, projectId: activeProjectId!, status: 'DONE' },
      {
        onSuccess: () => toast.success(`${activeSprint!.name} encerrada`),
        onError: () => toast.error('Não foi possível encerrar a sprint'),
        onSettled: () => setConfirmingClose(false),
      }
    )
  }

  // Indica se há busca ou filtro aplicado
  const filterActive = query.trim() !== '' || priority !== 'all'

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {/* Barra de ferramentas */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Campo de busca */}
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <label htmlFor="kanban-search" className="sr-only">
            Buscar tarefa
          </label>
          <input
            id="kanban-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tarefa ou responsável…"
            className={`${inputClass} w-full pl-9 pr-3`}
          />
        </div>

        {/* Filtro de prioridade */}
        <label htmlFor="kanban-priority" className="sr-only">
          Filtrar por prioridade
        </label>
        <select
          id="kanban-priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority | 'all')}
          className={`${inputClass} cursor-pointer px-3`}
        >
          <option value="all">Prioridade: todas</option>
          {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>

        {/* Limpar filtros: só aparece com filtro ativo */}
        {filterActive && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setPriority('all')
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700"
          >
            Limpar filtros
          </button>
        )}

        {/* Ações à direita */}
        <div className="ml-auto flex items-center gap-2">
          {/* Encerrar sprint (gestores), com confirmação */}
          {canManage &&
            (confirmingClose ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 py-1 pl-3 pr-1 text-xs">
                <span className="font-medium text-rose-700">Encerrar {activeSprint.name}?</span>
                <button
                  type="button"
                  onClick={() => setConfirmingClose(false)}
                  className="rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-white"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleCloseSprint}
                  disabled={updatingSprint}
                  className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {updatingSprint ? 'Encerrando…' : 'Encerrar'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingClose(true)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-800"
              >
                Encerrar sprint
              </button>
            ))}
          {/* Abre o modal de nova tarefa */}
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-card transition-colors hover:bg-brand-700"
          >
            <Icon name="plus" className="h-4 w-4" strokeWidth={2.5} />
            Nova tarefa
          </button>
        </div>
      </div>

      {/* Quadro */}
      {loadingTasks ? (
        <div className="grid auto-cols-[minmax(16rem,1fr)] grid-flow-col gap-4 overflow-hidden" aria-busy="true">
          {/* Esqueleto das colunas enquanto carrega */}
          {COLUMNS.map((c) => (
            <div key={c} className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-100/70" />
          ))}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragTask(null)}
        >
          {/* Uma coluna por status */}
          <div className="grid auto-cols-[minmax(16rem,1fr)] grid-flow-col items-start gap-4 overflow-x-auto pb-2">
            {COLUMNS.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                tasks={visibleTasks.filter((t) => t.status === status)}
                totalCount={tasks.filter((t) => t.status === status).length}
                projectId={activeProjectId}
                sprintId={sprintId}
                onEditTask={onEditTask}
              />
            ))}
          </div>

          {/* Cópia do card que segue o cursor durante o arraste */}
          <DragOverlay dropAnimation={null}>
            {activeDragTask && <TaskCardView task={activeDragTask} overlay />}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  )
}
