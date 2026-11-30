import { useMemo, useState } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { useReportTasks } from '../../hooks/useReportTasks'
import { EmptyState } from '../../components/EmptyState'
import type { Task, TaskStatus, TaskPriority } from '../../hooks/useKanban'

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<TaskStatus, string> = {
  backlog:  'Backlog',
  todo:     'A Fazer',
  doing:    'Em Andamento',
  testing:  'Testando',
  review:   'Revisão',
  done:     'Concluído',
}

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low:    'Baixa',
  medium: 'Média',
  high:   'Alta',
}

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low:    'bg-gray-100 text-gray-600',
  medium: 'bg-yellow-100 text-yellow-700',
  high:   'bg-red-100 text-red-700',
}

const ALL_STATUSES: TaskStatus[] = ['backlog', 'todo', 'doing', 'testing', 'review', 'done']

function formatDate(dateStr: string | null) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('pt-BR')
}

function slugify(str: string) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

// ── CSV Export ────────────────────────────────────────────────────────────────

function exportCSV(tasks: Task[], projectName: string) {
  const BOM = '\uFEFF'
  const headers = ['Título', 'Status', 'Prioridade', 'Responsável', 'Vencimento', 'Criado em']
  const rows = tasks.map((t) => [
    t.title,
    STATUS_LABELS[t.status],
    PRIORITY_LABELS[t.priority],
    t.assignee?.name ?? '',
    formatDate(t.dueDate),
    formatDate(t.createdAt),
  ])

  const csvContent =
    BOM +
    [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n')

  const date = new Date().toISOString().slice(0, 10)
  const filename = `nextask-${slugify(projectName)}-${date}.csv`

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function ReportsSkeleton() {
  return (
    <div className="p-6 animate-pulse space-y-4">
      <div className="h-7 w-40 rounded bg-gray-200" />
      <div className="h-10 w-full rounded-lg bg-gray-200" />
      <div className="rounded-xl border border-gray-200 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex gap-4 px-4 py-3 border-b border-gray-100">
            <div className="h-4 flex-1 rounded bg-gray-200" />
            <div className="h-4 w-20 rounded bg-gray-200" />
            <div className="h-4 w-16 rounded bg-gray-200" />
            <div className="h-4 w-24 rounded bg-gray-200" />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── ReportsPage ───────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const { activeProjectId } = useProjectStore()
  const { data: project } = useProject(activeProjectId)
  const { data: tasks = [], isLoading } = useReportTasks(activeProjectId)

  const [selectedStatuses, setSelectedStatuses] = useState<TaskStatus[]>([])
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([])

  // Responsáveis únicos presentes nas tarefas
  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of tasks) {
      if (t.assignee) map.set(t.assignee.id, t.assignee.name)
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [tasks])

  // Filtro client-side — sem re-requisição
  const filteredTasks = useMemo(() => {
    return tasks.filter(
      (t) =>
        (selectedStatuses.length === 0 || selectedStatuses.includes(t.status)) &&
        (selectedAssignees.length === 0 ||
          (t.assignee && selectedAssignees.includes(t.assignee.id)))
    )
  }, [tasks, selectedStatuses, selectedAssignees])

  function toggleStatus(s: TaskStatus) {
    setSelectedStatuses((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    )
  }

  function toggleAssignee(id: string) {
    setSelectedAssignees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  if (!activeProjectId) {
    return (
      <EmptyState
        title="Selecione um projeto"
        message="Selecione um projeto na barra lateral para ver os relatórios"
      />
    )
  }

  if (isLoading) return <ReportsSkeleton />

  return (
    <div className="p-6 space-y-5">
      {/* Header + botões de exportação */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        {/* Título só na impressão — na tela ele está na Topbar */}
        <div className="hidden print:block">
          <h2 className="text-xl font-bold text-gray-900">Relatórios</h2>
          {project && (
            <p className="text-sm text-gray-500 mt-0.5">{project.name}</p>
          )}
        </div>
        <div className="flex gap-2 no-print ml-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            🖨 Exportar PDF
          </button>
          <button
            type="button"
            onClick={() => exportCSV(filteredTasks, project?.name ?? 'nextask')}
            disabled={filteredTasks.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            ⬇ Exportar CSV
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3 no-print">
        {/* Status */}
        <div>
          <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Status</p>
          <div className="flex flex-wrap gap-2">
            {ALL_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleStatus(s)}
                className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                  selectedStatuses.includes(s)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
            {selectedStatuses.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedStatuses([])}
                className="rounded-full px-3 py-1 text-xs text-gray-400 hover:text-gray-600"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {/* Responsáveis */}
        {assigneeOptions.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Responsável</p>
            <div className="flex flex-wrap gap-2">
              {assigneeOptions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => toggleAssignee(a.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    selectedAssignees.includes(a.id)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                  }`}
                >
                  {a.name}
                </button>
              ))}
              {selectedAssignees.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedAssignees([])}
                  className="rounded-full px-3 py-1 text-xs text-gray-400 hover:text-gray-600"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Contagem de resultados */}
      <p className="text-xs text-gray-400 no-print">
        {filteredTasks.length} {filteredTasks.length === 1 ? 'tarefa' : 'tarefas'} encontradas
        {(selectedStatuses.length > 0 || selectedAssignees.length > 0) && ' (filtro ativo)'}
      </p>

      {/* Tabela — visível no print também */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-3 text-left font-medium text-gray-500">Título</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Status</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Prioridade</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Responsável</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Vencimento</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Criado em</th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-400">
                  Nenhuma tarefa encontrada com os filtros aplicados.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => (
                <tr key={task.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                  <td className="px-4 py-3 font-medium text-gray-800 max-w-xs truncate">
                    {task.title}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{STATUS_LABELS[task.status]}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${PRIORITY_COLORS[task.priority]}`}
                    >
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{task.assignee?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(task.dueDate)}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(task.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
