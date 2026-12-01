import { Link } from 'react-router'
import type { Task } from '../../hooks/useKanban'
import type { SprintSummary } from '../../hooks/useProject'
import { Card, CardHeader } from '../../components/ui/Card'
import { Icon } from '../../components/ui/Icon'
import { STATUS_META, STATUS_ORDER, formatShortDate } from '../../lib/taskMeta'
import { describeDeadline, elapsedFraction } from '../../lib/sprint'

// Props do painel de ritmo da sprint
interface SprintPacePanelProps {
  // Sprint em andamento (null se não houver)
  sprint: SprintSummary | null
  // Tarefas da sprint
  tasks: Task[]
  // Se as tarefas ainda estão carregando
  isLoading: boolean
}

// Resultado do ritmo: texto e classes de cor
type Pace = { label: string; tone: string; dot: string }

/**
 * Compara o tempo decorrido da sprint com a fração de tarefas concluídas.
 * Uma diferença de até 10 p.p. é considerada dentro do ritmo.
 */
function getPace(elapsed: number, delivered: number): Pace {
  // Quanto o tempo está à frente da entrega
  const gap = elapsed - delivered
  if (gap <= 0.1) return { label: 'No ritmo', tone: 'text-emerald-700 bg-emerald-50', dot: 'bg-emerald-500' }
  if (gap <= 0.25) return { label: 'Um pouco atrás', tone: 'text-amber-700 bg-amber-50', dot: 'bg-amber-500' }
  return { label: 'Atrás do ritmo', tone: 'text-rose-700 bg-rose-50', dot: 'bg-rose-500' }
}

/** Barra de progresso com rótulo e percentual. */
function Meter({ label, value, barClass }: { label: string; value: number; barClass: string }) {
  // Converte a fração (0–1) em percentual inteiro
  const pct = Math.round(value * 100)
  return (
    <div>
      {/* Rótulo e percentual */}
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="text-sm font-bold tabular-nums text-slate-900">{pct}%</span>
      </div>
      {/* Barra acessível */}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded-full transition-all duration-500 ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Painel principal do dashboard: tempo × entrega da sprint em andamento. */
export function SprintPacePanel({ sprint, tasks, isLoading }: SprintPacePanelProps) {
  // Sem sprint ativa: convida a iniciar uma no backlog
  if (!sprint) {
    return (
      <Card className="flex flex-col lg:col-span-8">
        <CardHeader title="Sprint em andamento" description="Tempo decorrido comparado às entregas" />
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">Nenhuma sprint em andamento</p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Inicie uma sprint planejada no backlog para acompanhar o ritmo de entrega aqui.
          </p>
          <Link
            to="/backlog"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            Ir para o backlog <Icon name="arrowRight" className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Card>
    )
  }

  // Total e concluídas da sprint
  const total = tasks.length
  const done = tasks.filter((t) => t.status === 'done').length
  // Fração entregue (0–1)
  const delivered = total === 0 ? 0 : done / total
  // Fração do tempo já passado (null se faltar data)
  const elapsed = elapsedFraction(sprint.startDate, sprint.endDate)
  // Ritmo só é calculado com datas e tarefas
  const pace = elapsed !== null && total > 0 ? getPace(elapsed, delivered) : null
  // Texto do prazo restante
  const deadline = describeDeadline(sprint.endDate)

  // Quantidade de tarefas por status, na ordem do quadro (sem zeros)
  const segments = STATUS_ORDER.map((status) => ({
    status,
    count: tasks.filter((t) => t.status === status).length,
  })).filter((s) => s.count > 0)

  return (
    <Card className="flex flex-col lg:col-span-8">
      {/* Cabeçalho com selo de ritmo */}
      <CardHeader
        title={`${sprint.name} — tempo × entrega`}
        description="Quanto da sprint já passou comparado a quanto já foi concluído"
        action={
          pace && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${pace.tone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${pace.dot}`} aria-hidden="true" />
              {pace.label}
            </span>
          )
        }
      />

      {/* Carregando: placeholders; senão, conteúdo do painel */}
      {isLoading ? (
        <div className="flex-1 space-y-4 animate-pulse">
          <div className="h-8 rounded bg-slate-100" />
          <div className="h-8 rounded bg-slate-100" />
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-5">
          {/* Barras de tempo decorrido e de entrega */}
          <div className="grid gap-4 sm:grid-cols-2">
            {elapsed !== null ? (
              <Meter label="Tempo decorrido" value={elapsed} barClass="bg-slate-400" />
            ) : (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Defina início e término da sprint para medir o tempo decorrido.
              </div>
            )}
            <Meter label={`Concluído (${done} de ${total} tarefas)`} value={delivered} barClass="bg-brand-600" />
          </div>

          {/* Composição da sprint por status */}
          <div>
            <p className="mb-2 text-xs font-medium text-slate-600">Tarefas da sprint por etapa</p>
            {total === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma tarefa nesta sprint ainda.</p>
            ) : (
              <>
                {/* Barra empilhada: largura proporcional a cada status */}
                <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                  {segments.map((s) => (
                    <div
                      key={s.status}
                      className={`${STATUS_META[s.status].bar} h-full`}
                      style={{ width: `${(s.count / total) * 100}%` }}
                    />
                  ))}
                </div>
                {/* Legenda com a contagem de cada status */}
                <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                  {segments.map((s) => (
                    <li key={s.status} className="flex items-center gap-1.5 text-slate-600">
                      <span className={`h-2 w-2 rounded-full ${STATUS_META[s.status].dot}`} aria-hidden="true" />
                      {STATUS_META[s.status].label}
                      <span className="font-semibold tabular-nums text-slate-900">{s.count}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Datas de início/término e prazo restante */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            <span>Início: {sprint.startDate ? formatShortDate(sprint.startDate) : '—'}</span>
            <span>Término: {sprint.endDate ? formatShortDate(sprint.endDate) : '—'}</span>
            {deadline && <span className="font-semibold text-slate-700">{deadline}</span>}
          </div>
        </div>
      )}
    </Card>
  )
}
