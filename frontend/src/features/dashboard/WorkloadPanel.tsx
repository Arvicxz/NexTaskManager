import { Card, CardHeader } from '../../components/ui/Card'
import { Avatar } from '../../components/ui/Avatar'

interface WorkloadPanelProps {
  workload: Array<{ id: string; name: string; count: number }>
}

/** Tarefas atribuídas a cada membro, comparadas a quem tem mais. */
export function WorkloadPanel({ workload }: WorkloadPanelProps) {
  const maxCount = Math.max(1, ...workload.map((w) => w.count))

  return (
    <Card>
      <CardHeader title="Carga por membro" description="Tarefas atribuídas no projeto" />
      {workload.length === 0 ? (
        <p className="text-xs text-slate-400">Nenhuma tarefa atribuída ainda.</p>
      ) : (
        <ul className="space-y-3">
          {workload.map((w) => (
            <li key={w.id} className="flex items-center gap-3">
              <Avatar name={w.name} />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-slate-700">{w.name}</span>
                  <span className="ml-2 shrink-0 font-semibold tabular-nums text-slate-600">
                    {w.count} {w.count === 1 ? 'tarefa' : 'tarefas'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all duration-300"
                    style={{ width: `${Math.round((w.count / maxCount) * 100)}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
