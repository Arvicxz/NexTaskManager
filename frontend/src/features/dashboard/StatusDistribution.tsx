import { Card, CardHeader } from '../../components/ui/Card'
import { STATUS_META, STATUS_ORDER } from '../../lib/taskMeta'

/** Proporção de tarefas do projeto inteiro em cada status. */
export function StatusDistribution({ counts }: { counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0)

  return (
    <Card className="lg:col-span-4">
      <CardHeader title="Distribuição por status" description={`${total} tarefas no projeto`} />
      <ul className="space-y-3">
        {STATUS_ORDER.map((status) => {
          const count = counts[status] ?? 0
          const pct = total === 0 ? 0 : Math.round((count / total) * 100)
          return (
            <li key={status}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{STATUS_META[status].label}</span>
                <span className="font-semibold tabular-nums text-slate-600">
                  {count} <span className="font-normal text-slate-400">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${STATUS_META[status].bar}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
