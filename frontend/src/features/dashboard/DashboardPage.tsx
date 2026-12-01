import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { useSprints } from '../../hooks/useSprints'
import { useKanban } from '../../hooks/useKanban'
import { EmptyState } from '../../components/EmptyState'
import { IN_FLOW_STATUSES } from '../../lib/taskMeta'
import { describeDeadline } from '../../lib/sprint'
import { StatCard, Pill } from './StatCard'
import { SprintPacePanel } from './SprintPacePanel'
import { StatusDistribution } from './StatusDistribution'
import { WorkloadPanel } from './WorkloadPanel'
import { AttentionPanel } from './AttentionPanel'

/** Esqueleto exibido enquanto o dashboard carrega. */
function DashboardSkeleton() {
  return (
    <div className="space-y-6 p-4 animate-pulse sm:p-6" aria-busy="true" aria-label="Carregando dashboard">
      {/* 4 cartões de indicadores */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      {/* Painel da sprint + distribuição */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-72 rounded-xl border border-slate-200 bg-white lg:col-span-8" />
        <div className="h-72 rounded-xl border border-slate-200 bg-white lg:col-span-4" />
      </div>
      {/* Carga de trabalho + atenção */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-48 rounded-xl border border-slate-200 bg-white" />
        <div className="h-48 rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  )
}

/** Página de dashboard do projeto ativo. */
export default function DashboardPage() {
  // Projeto selecionado na barra lateral
  const { activeProjectId } = useProjectStore()
  // Dados resumidos do projeto (contagens, atrasos, carga)
  const { data, isLoading } = useProject(activeProjectId)
  // Sprints do projeto
  const { data: sprints } = useSprints(activeProjectId)
  // Sprint em andamento (se houver)
  const activeSprint = sprints?.find((s) => s.status === 'IN_PROGRESS') ?? null
  // Tarefas da sprint em andamento
  const { data: kanban, isLoading: loadingSprintTasks } = useKanban(
    activeProjectId,
    activeSprint?.id ?? null
  )

  // Sem projeto selecionado: pede para escolher um
  if (!activeProjectId) {
    return (
      <EmptyState
        icon="dashboard"
        title="Selecione um projeto"
        message="Escolha um projeto na barra lateral para ver os indicadores."
      />
    )
  }

  // Carregando: mostra o esqueleto
  if (isLoading) return <DashboardSkeleton />

  // Projeto não retornado pela API
  if (!data) {
    return (
      <EmptyState
        icon="alert"
        title="Projeto não encontrado"
        message="O projeto selecionado não está disponível. Escolha outro na barra lateral."
      />
    )
  }

  // Contagem de tarefas por status
  const counts = data.taskCountsByStatus
  // Total de tarefas do projeto
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  // Tarefas concluídas e percentual
  const done = counts['done'] ?? 0
  const donePct = total === 0 ? 0 : Math.round((done / total) * 100)
  // Soma das tarefas em status de fluxo (andamento, teste, revisão)
  const inFlow = IN_FLOW_STATUSES.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  const sprintTasks = kanban?.tasks ?? []
  // Texto do prazo da sprint (ex.: "faltam 3 dias")
  const deadline = activeSprint ? describeDeadline(activeSprint.endDate) : null

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Descrição do projeto, se houver */}
      {data.description && <p className="max-w-3xl text-sm text-slate-500">{data.description}</p>}

      {/* Indicadores */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Progresso: concluídas / total com barra */}
        <StatCard
          label="Progresso do projeto"
          icon="bolt"
          tone="brand"
          value={`${done} / ${total}`}
          badge={<Pill tone="emerald">{donePct}%</Pill>}
          footer={
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label="Tarefas concluídas no projeto"
              aria-valuenow={donePct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-brand-600 transition-all duration-500"
                style={{ width: `${donePct}%` }}
              />
            </div>
          }
        />

        {/* Tarefas em fluxo */}
        <StatCard
          label="Em fluxo"
          icon="clock"
          tone="amber"
          value={inFlow}
          badge={<span className="text-xs font-medium text-slate-500">{inFlow === 1 ? 'tarefa' : 'tarefas'}</span>}
          footer={<p className="text-xs text-slate-400">Em andamento, testando ou em revisão</p>}
        />

        {/* Tarefas atrasadas (destaque se houver alguma) */}
        <StatCard
          label="Atrasadas"
          icon="alert"
          tone="rose"
          value={data.overdueCount}
          highlight={data.overdueCount > 0}
          badge={
            data.overdueCount > 0 ? <Pill tone="rose">Requer atenção</Pill> : <Pill tone="emerald">Tudo em dia</Pill>
          }
          footer={<p className="text-xs text-slate-400">Prazo vencido e ainda não concluídas</p>}
        />

        {/* Sprint ativa: prazo; sem sprint: quantas estão planejadas */}
        <StatCard
          label="Sprint"
          icon="calendar"
          tone="emerald"
          value={<span className="text-xl">{activeSprint?.name ?? 'Nenhuma ativa'}</span>}
          footer={
            <p className="text-xs text-slate-400">
              {activeSprint
                ? deadline ?? 'Sem data de término definida'
                : `${sprints?.filter((s) => s.status === 'PLANNED').length ?? 0} planejada(s) no backlog`}
            </p>
          }
        />
      </div>

      {/* Sprint + distribuição */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SprintPacePanel sprint={activeSprint} tasks={sprintTasks} isLoading={loadingSprintTasks} />
        <StatusDistribution counts={counts} />
      </div>

      {/* Pessoas + atenção */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <WorkloadPanel workload={data.workloadByAssignee} />
        <AttentionPanel
          projectOverdueCount={data.overdueCount}
          sprintTasks={sprintTasks}
          hasActiveSprint={!!activeSprint}
        />
      </div>
    </div>
  )
}
