import { useState } from 'react'
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { useProjectStore } from '../../store/projectStore'
import { useSprints, useCreateSprint, useUpdateSprint } from '../../hooks/useSprints'
import { useKanban, useUpdateTaskStatus, type Task, type TaskStatus } from '../../hooks/useKanban'
import { KanbanColumn } from './KanbanColumn'
import { TaskCard } from './TaskCard'
import { EmptyState } from '../../components/EmptyState'
import { LoadingSpinner } from '../../components/LoadingSpinner'

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'A Fazer' },
  { status: 'doing', label: 'Em Andamento' },
  { status: 'testing', label: 'Testando' },
  { status: 'review', label: 'Revisão' },
  { status: 'done', label: 'Concluído' },
]

interface KanbanBoardProps {
  onCreateTask: () => void
  onEditTask: (task: Task) => void
}

export function KanbanBoard({ onCreateTask, onEditTask }: KanbanBoardProps) {
  const { activeProjectId } = useProjectStore()
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null)

  const { data: sprintsData, isLoading: loadingSprints } = useSprints(activeProjectId)
  const { mutate: createSprint, isPending: creatingS } = useCreateSprint()
  const { mutate: updateSprint, isPending: startingS } = useUpdateSprint()
  const { mutate: updateTaskStatus } = useUpdateTaskStatus()

  const activeSprint = sprintsData?.find((s) => s.status === 'IN_PROGRESS') ?? null
  const plannedSprints = sprintsData?.filter((s) => s.status === 'PLANNED') ?? []

  const { data: kanbanData, isLoading: loadingTasks } = useKanban(
    activeProjectId,
    activeSprint?.id ?? null
  )

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  )

  if (!activeProjectId) {
    return (
      <EmptyState
        title="Nenhum projeto selecionado"
        message="Selecione um projeto na barra lateral para ver o Kanban"
      />
    )
  }

  if (loadingSprints) return <LoadingSpinner />

  // Sem sprint ativa — exibe opções de criar ou iniciar sprint
  if (!activeSprint) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 p-8">
        <div className="text-4xl">🏃</div>
        <h2 className="text-lg font-semibold text-gray-700">Nenhuma sprint em andamento</h2>
        <p className="text-sm text-gray-500 text-center max-w-sm">
          Crie uma nova sprint ou inicie uma sprint planejada para ver o board Kanban.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() =>
              createSprint({
                name: `Sprint ${(sprintsData?.length ?? 0) + 1}`,
                projectId: activeProjectId,
              })
            }
            disabled={creatingS}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
          >
            {creatingS ? 'Criando...' : 'Nova Sprint'}
          </button>

          {plannedSprints.length > 0 && (
            <button
              onClick={() =>
                updateSprint({
                  id: plannedSprints[0].id,
                  projectId: activeProjectId,
                  status: 'IN_PROGRESS',
                })
              }
              disabled={startingS}
              className="px-4 py-2 rounded-lg border border-blue-600 text-blue-600 text-sm font-medium hover:bg-blue-50 disabled:opacity-60"
            >
              {startingS ? 'Iniciando...' : `Iniciar "${plannedSprints[0].name}"`}
            </button>
          )}
        </div>
      </div>
    )
  }

  const tasks = kanbanData?.tasks ?? []

  // Agrupa tarefas por status
  const tasksByStatus = COLUMNS.reduce<Record<TaskStatus, Task[]>>(
    (acc, col) => {
      acc[col.status] = tasks.filter((t) => t.status === col.status)
      return acc
    },
    {} as Record<TaskStatus, Task[]>
  )

  function handleDragStart(event: DragStartEvent) {
    const task = tasks.find((t) => t.id === event.active.id)
    setActiveDragTask(task ?? null)
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDragTask(null)
    const { active, over } = event
    if (!over || active.id === over.id) return

    const taskId = active.id as string
    const newStatus = over.id as TaskStatus

    // Verifica se o destino é uma coluna válida
    if (!COLUMNS.some((c) => c.status === newStatus)) return

    const task = tasks.find((t) => t.id === taskId)
    if (!task || task.status === newStatus) return

    updateTaskStatus({
      id: taskId,
      status: newStatus,
      projectId: activeProjectId!,
      sprintId: activeSprint!.id,
    })
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header do board */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-white">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Kanban</h1>
          <p className="text-xs text-gray-500">
            Sprint ativa:{' '}
            <span className="font-medium text-blue-600">{activeSprint.name}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() =>
              updateSprint({
                id: activeSprint.id,
                projectId: activeProjectId,
                status: 'DONE',
              })
            }
            className="text-sm text-gray-500 hover:text-gray-700 border border-gray-200 px-3 py-1.5 rounded-lg hover:bg-gray-50"
          >
            Encerrar sprint
          </button>
          <button
            onClick={onCreateTask}
            className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700"
          >
            + Tarefa
          </button>
        </div>
      </div>

      {/* Board */}
      {loadingTasks ? (
        <LoadingSpinner />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 p-6 overflow-x-auto flex-1">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.status}
                status={col.status}
                label={col.label}
                tasks={tasksByStatus[col.status]}
                projectId={activeProjectId}
                sprintId={activeSprint.id}
                onEditTask={onEditTask}
              />
            ))}
          </div>

          {/* Overlay do card sendo arrastado */}
          <DragOverlay>
            {activeDragTask && (
              <TaskCard
                task={activeDragTask}
                projectId={activeProjectId}
                sprintId={activeSprint.id}
                onEdit={() => {}}
              />
            )}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  )
}
