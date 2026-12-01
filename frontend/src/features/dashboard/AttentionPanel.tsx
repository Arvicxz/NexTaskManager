import { Link } from 'react-router'
import type { Task } from '../../hooks/useKanban'
import { Card, CardHeader } from '../../components/ui/Card'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { PRIORITY_META, formatShortDate, isOverdue } from '../../lib/taskMeta'

// Props do painel de tarefas que precisam de atenção
interface AttentionPanelProps {
  /** Tarefas atrasadas no projeto inteiro (vem do backend). */
  projectOverdueCount: number
  /** Tarefas da sprint em andamento — a lista mostra as atrasadas dela. */
  sprintTasks: Task[]
  // Se existe sprint em andamento
  hasActiveSprint: boolean
}

// Máximo de tarefas listadas no painel
const MAX_ITEMS = 5

/** Painel com as tarefas atrasadas da sprint em andamento. */
export function AttentionPanel({ projectOverdueCount, sprintTasks, hasActiveSprint }: AttentionPanelProps) {
  const now = new Date()
  // Tarefas atrasadas da sprint, da mais antiga para a mais recente
  const overdue = sprintTasks
    .filter((t) => isOverdue(t, now))
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime())

  return (
    <Card>
      {/* Cabeçalho: total atrasado no projeto + link para o quadro */}
      <CardHeader
        title="Precisa de atenção"
        description={
          projectOverdueCount === 0
            ? 'Nenhuma tarefa atrasada no projeto'
            : `${projectOverdueCount} ${projectOverdueCount === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'} no projeto`
        }
        action={
          hasActiveSprint && (
            <Link
              to="/kanban"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Abrir quadro <Icon name="arrowRight" className="h-3.5 w-3.5" />
            </Link>
          )
        }
      />

      {/* Sem atrasos: mensagem positiva; senão, lista das atrasadas */}
      {overdue.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
          <Icon name="check" className="h-4 w-4" strokeWidth={2.5} />
          {hasActiveSprint ? 'Nenhum prazo vencido na sprint em andamento.' : 'Nada pendente por aqui.'}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {/* Mostra só as primeiras MAX_ITEMS tarefas */}
          {overdue.slice(0, MAX_ITEMS).map((task) => (
            <li key={task.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              {/* Ponto colorido da prioridade */}
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${PRIORITY_META[task.priority].dot}`}
                title={`Prioridade ${PRIORITY_META[task.priority].label}`}
                aria-hidden="true"
              />
              {/* Título e data de vencimento */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{task.title}</p>
                <p className="text-xs font-medium text-rose-600">
                  Venceu em {formatShortDate(task.dueDate!)}
                </p>
              </div>
              {/* Avatar do responsável, se houver */}
              {task.assignee && <Avatar name={task.assignee.name} size="xs" />}
            </li>
          ))}
          {/* Contador das que ficaram de fora */}
          {overdue.length > MAX_ITEMS && (
            <li className="pt-2.5 text-xs text-slate-500">
              e mais {overdue.length - MAX_ITEMS} na sprint
            </li>
          )}
        </ul>
      )}
    </Card>
  )
}
