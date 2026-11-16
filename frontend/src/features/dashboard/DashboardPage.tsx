import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { EmptyState } from '../../components/EmptyState'

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  backlog: { label: 'Backlog',      color: 'text-gray-600',   bg: 'bg-gray-50 border-gray-200' },
  todo:    { label: 'A Fazer',      color: 'text-blue-600',   bg: 'bg-blue-50 border-blue-200' },
  doing:   { label: 'Em Andamento', color: 'text-yellow-600', bg: 'bg-yellow-50 border-yellow-200' },
  testing: { label: 'Testando',     color: 'text-purple-600', bg: 'bg-purple-50 border-purple-200' },
  review:  { label: 'Revisão',      color: 'text-orange-600', bg: 'bg-orange-50 border-orange-200' },
  done:    { label: 'Concluído',    color: 'text-green-600',  bg: 'bg-green-50 border-green-200' },
}

const STATUS_ORDER = ['backlog', 'todo', 'doing', 'testing', 'review', 'done']

// ── Skeleton ──────────────────────────────────────────────────────────────────

function DashboardSkeleton() {
  return (
    <div className="p-6 space-y-6 animate-pulse">
      <div className="h-7 w-48 rounded bg-gray-200" />
      {/* Progress */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
        <div className="h-4 w-32 rounded bg-gray-200" />
        <div className="h-3 w-full rounded-full bg-gray-200" />
      </div>
      {/* Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2">
            <div className="h-3 w-16 rounded bg-gray-200" />
            <div className="h-6 w-10 rounded bg-gray-200" />
          </div>
        ))}
      </div>
      {/* Workload + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
          <div className="h-4 w-28 rounded bg-gray-200" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-full bg-gray-200" />
              <div className="flex-1 h-3 rounded bg-gray-200" />
              <div className="h-3 w-6 rounded bg-gray-200" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
          <div className="h-4 w-24 rounded bg-gray-200" />
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-gray-100" />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── ProgressBar ───────────────────────────────────────────────────────────────

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-gray-700">Progresso geral</span>
        <span className="text-sm font-bold text-gray-900">{pct}%</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-green-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      <p className="mt-1.5 text-xs text-gray-400">
        {done} de {total} tarefas concluídas
      </p>
    </div>
  )
}

// ── MetricCards ───────────────────────────────────────────────────────────────

function MetricCards({ counts }: { counts: Record<string, number> }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {STATUS_ORDER.map((status) => {
        const cfg = STATUS_CONFIG[status]
        const count = counts[status] ?? 0
        return (
          <div
            key={status}
            className={`rounded-xl border p-4 ${cfg.bg}`}
          >
            <p className={`text-xs font-medium ${cfg.color}`}>{cfg.label}</p>
            <p className={`text-2xl font-bold mt-1 ${cfg.color}`}>{count}</p>
          </div>
        )
      })}
    </div>
  )
}

// ── WorkloadList ──────────────────────────────────────────────────────────────

function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
}

function WorkloadList({
  workload,
}: {
  workload: Array<{ id: string; name: string; count: number }>
}) {
  const maxCount = workload[0]?.count ?? 1

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Carga por membro</h3>
      {workload.length === 0 ? (
        <p className="text-xs text-gray-400 italic">Nenhuma tarefa atribuída.</p>
      ) : (
        <ul className="space-y-3">
          {workload.map((w) => (
            <li key={w.id} className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-semibold shrink-0">
                {getInitials(w.name)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-medium text-gray-700 truncate">{w.name}</span>
                  <span className="text-xs text-gray-500 ml-2 shrink-0">{w.count}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-400 transition-all duration-300"
                    style={{ width: `${Math.round((w.count / maxCount) * 100)}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── AlertList ─────────────────────────────────────────────────────────────────

function AlertList({ overdueCount }: { overdueCount: number }) {
  const hasAlerts = overdueCount > 0

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Alertas</h3>
      {!hasAlerts ? (
        <div className="flex items-center gap-2 text-green-600">
          <span className="text-lg">✓</span>
          <p className="text-sm">Nenhum alerta! Tudo em dia.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {overdueCount > 0 && (
            <li className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5">
              <span className="text-red-500 text-base leading-none mt-0.5">⚠</span>
              <div>
                <p className="text-sm font-medium text-red-700">
                  {overdueCount} {overdueCount === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}
                </p>
                <p className="text-xs text-red-500 mt-0.5">
                  Com data de vencimento passada e ainda não concluídas.
                </p>
              </div>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

// ── DashboardPage ─────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { activeProjectId } = useProjectStore()
  const { data, isLoading } = useProject(activeProjectId)

  if (!activeProjectId) {
    return (
      <EmptyState
        title="Selecione um projeto"
        message="Selecione um projeto na barra lateral para ver o dashboard"
      />
    )
  }

  if (isLoading) return <DashboardSkeleton />

  if (!data) {
    return (
      <EmptyState
        title="Projeto não encontrado"
        message="O projeto selecionado não está disponível"
      />
    )
  }

  const total = Object.values(data.taskCountsByStatus).reduce((a, b) => a + b, 0)
  const done = data.taskCountsByStatus['done'] ?? 0

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-900">{data.name}</h1>
        {data.description && (
          <p className="text-sm text-gray-500 mt-0.5">{data.description}</p>
        )}
      </div>

      {/* Progresso */}
      <ProgressBar done={done} total={total} />

      {/* Cards de status */}
      <MetricCards counts={data.taskCountsByStatus} />

      {/* Workload + Alertas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WorkloadList workload={data.workloadByAssignee} />
        <AlertList overdueCount={data.overdueCount} />
      </div>
    </div>
  )
}
