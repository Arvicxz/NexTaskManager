import { useLocation } from 'react-router'
import { useProjects } from '../../hooks/useProjects'
import { useSprints } from '../../hooks/useSprints'
import { useProjectStore } from '../../store/projectStore'
import { describeDeadline } from '../../lib/sprint'
import { Icon } from '../ui/Icon'

// Título exibido para cada rota
const PAGE_TITLES: Record<string, string> = {
  '/': 'Visão Geral',
  '/kanban': 'Quadro Kanban',
  '/backlog': 'Backlog & Sprints',
  '/reports': 'Relatórios',
  '/users': 'Usuários',
}

// Props: abrir o menu e saber se ele está aberto
interface TopbarProps {
  onOpenMenu: () => void
  menuOpen: boolean
}

/** Cabeçalho da área de conteúdo: título da página, projeto ativo e sprint em andamento. */
export function Topbar({ onOpenMenu, menuOpen }: TopbarProps) {
// Rota atual, projeto ativo e dados de projetos e sprints
  const { pathname } = useLocation()
  const { activeProjectId } = useProjectStore()
  const { data: projects } = useProjects()
  const { data: sprints } = useSprints(activeProjectId)

// Título da página e nome do projeto ativo
  const title = PAGE_TITLES[pathname] ?? 'NexTask'
  const projectName = projects?.find((p) => p.id === activeProjectId)?.name
// Sprint em andamento, texto do prazo e se está atrasada
  const activeSprint = sprints?.find((s) => s.status === 'IN_PROGRESS')
  const deadline = activeSprint ? describeDeadline(activeSprint.endDate) : null
  const isLate = deadline?.startsWith('Atrasada')

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6">
      <div className="flex min-h-10 items-center gap-3">
{/* Botão abrir menu (só no mobile) */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="-ml-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Abrir menu"
          aria-controls="app-sidebar"
          aria-expanded={menuOpen}
        >
          <Icon name="menu" className="h-5 w-5" />
        </button>

{/* Título e projeto (projeto oculto na tela de usuários) */}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold leading-tight tracking-tight text-slate-900 sm:text-xl">
            {title}
          </h1>
          {projectName && pathname !== '/users' && (
            <p className="truncate text-xs text-slate-500">{projectName}</p>
          )}
        </div>

{/* Selo da sprint ativa: verde no prazo, vermelho atrasada */}
        {activeSprint && pathname !== '/users' && (
          <div className="ml-auto flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs sm:ml-3">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${isLate ? 'bg-rose-500' : 'bg-emerald-500'}`}
              aria-hidden="true"
            />
            <span className="font-semibold text-slate-700">{activeSprint.name}</span>
            {deadline && (
              <span className={`hidden sm:inline ${isLate ? 'font-medium text-rose-600' : 'text-slate-500'}`}>
                • {deadline}
              </span>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
