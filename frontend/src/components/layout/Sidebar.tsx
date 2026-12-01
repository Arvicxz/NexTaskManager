import { useEffect } from 'react'
import { NavLink } from 'react-router'
import { useProjects } from '../../hooks/useProjects'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'
import { Icon, type IconName } from '../ui/Icon'
import { Avatar } from '../ui/Avatar'

// Nome em português de cada papel
const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  MANAGER: 'Gerente',
  MEMBER: 'Membro',
}

// Props: estado do drawer e ações vindas do Layout
interface SidebarProps {
  /** Aberta no mobile (drawer). No desktop fica sempre visível. */
  open: boolean
  onClose: () => void
  onCreateProject: () => void
  onLogout: () => void
}

/** Menu lateral: marca, seletor de projeto, navegação e usuário. */
export function Sidebar({ open, onClose, onCreateProject, onLogout }: SidebarProps) {
// Projetos do usuário, projeto ativo e usuário logado
  const { data: projects, isLoading } = useProjects()
  const { activeProjectId, setActiveProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)

// Permissões: só admin vê Usuários; admin e gerente criam projeto
  const isAdmin = user?.role === 'ADMIN'
  const canCreateProject = isAdmin || user?.role === 'MANAGER'

  // Seleciona o primeiro projeto quando nenhum (ou um que não existe mais) está ativo
  useEffect(() => {
    if (!projects || projects.length === 0) return
    if (!activeProjectId || !projects.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(projects[0].id)
    }
  }, [projects, activeProjectId, setActiveProjectId])

// Links do menu; "Usuários" só aparece para admin
  const navLinks: { to: string; label: string; icon: IconName }[] = [
    { to: '/', label: 'Visão Geral', icon: 'dashboard' },
    { to: '/kanban', label: 'Quadro Kanban', icon: 'kanban' },
    { to: '/backlog', label: 'Backlog & Sprints', icon: 'backlog' },
    { to: '/reports', label: 'Relatórios', icon: 'reports' },
    ...(isAdmin ? [{ to: '/users', label: 'Usuários', icon: 'users' as const }] : []),
  ]

  return (
    <aside
      id="app-sidebar"
      className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      {/* Marca */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <div className="flex items-center gap-2.5">
          <img src="/logo-icon.png" alt="" className="h-8 w-8 object-contain" />
          <div className="leading-none">
            <span className="block text-base font-bold tracking-tight text-slate-900">NexTask</span>
            <span className="text-[11px] font-medium text-slate-400">Scrum &amp; Kanban</span>
          </div>
        </div>
{/* Fechar menu (só no mobile) */}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
          aria-label="Fechar menu"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>

      {/* Projeto ativo */}
      <div className="border-b border-slate-200 p-4">
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="project-select"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-400"
          >
            Projeto
          </label>
{/* Botão Novo projeto (admin e gerente) */}
          {canCreateProject && (
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <Icon name="plus" className="h-3 w-3" strokeWidth={2.5} />
              Novo
            </button>
          )}
        </div>

{/* Carregando, seletor de projetos ou aviso de lista vazia */}
        {isLoading ? (
          <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
        ) : projects && projects.length > 0 ? (
          <div className="relative">
            <select
              id="project-select"
              value={activeProjectId ?? ''}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="w-full cursor-pointer appearance-none truncate rounded-lg border border-slate-200 bg-slate-50 py-2 pl-3 pr-8 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Icon
              name="chevronDown"
              className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500">
            {canCreateProject
              ? 'Nenhum projeto ainda. Crie o primeiro.'
              : 'Você ainda não participa de nenhum projeto.'}
          </p>
        )}
      </div>

      {/* Navegação */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navegação principal">
        {navLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon name={link.icon} className="h-4 w-4 shrink-0" />
            <span>{link.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Usuário */}
      {user && (
        <div className="border-t border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-800">{user.name}</p>
              <span className="mt-0.5 inline-flex items-center rounded-full border border-brand-100 bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                {ROLE_LABELS[user.role] ?? user.role}
              </span>
            </div>
{/* Botão sair */}
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sair da conta"
              title="Sair"
            >
              <Icon name="logout" className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
