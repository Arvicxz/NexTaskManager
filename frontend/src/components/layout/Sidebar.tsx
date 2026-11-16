import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useProjects } from '../../hooks/useProjects'
import { useProjectStore } from '../../store/projectStore'
import { useAuthStore } from '../../store/authStore'

interface SidebarProps {
  onCreateProject: () => void
}

export function Sidebar({ onCreateProject }: SidebarProps) {
  const location = useLocation()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const { data: projects, isLoading } = useProjects()
  const { activeProjectId, setActiveProjectId } = useProjectStore()
  const user = useAuthStore((s) => s.user)

  const isAdmin = user?.role === 'ADMIN'
  const isManager = user?.role === 'MANAGER'
  const canCreateProject = isAdmin || isManager

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: '⊞' },
    { to: '/kanban', label: 'Kanban', icon: '▦' },
    { to: '/backlog', label: 'Backlog', icon: '☰' },
    { to: '/reports', label: 'Relatórios', icon: '📊' },
    ...(isAdmin ? [{ to: '/users', label: 'Usuários', icon: '👥' }] : []),
  ]

  return (
    <aside
      className={`flex flex-col bg-white border-r border-gray-200 transition-all duration-200 ${
        isCollapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200">
        {!isCollapsed && (
          <span className="text-lg font-bold text-blue-600">NexTask Manager</span>
        )}
        <button
          onClick={() => setIsCollapsed((v) => !v)}
          className="p-1 rounded hover:bg-gray-100 text-gray-500"
          aria-label={isCollapsed ? 'Expandir sidebar' : 'Recolher sidebar'}
        >
          {isCollapsed ? '→' : '←'}
        </button>
      </div>

      {/* Navegação */}
      <nav className="p-2 border-b border-gray-200">
        {navLinks.map((link) => {
          const isActive = location.pathname === link.to
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
              title={isCollapsed ? link.label : undefined}
            >
              <span>{link.icon}</span>
              {!isCollapsed && <span>{link.label}</span>}
            </Link>
          )
        })}
      </nav>

      {/* Lista de Projetos */}
      <div className="flex-1 overflow-y-auto p-2">
        {!isCollapsed && (
          <div className="flex items-center justify-between px-2 py-1 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Projetos
            </span>
            {canCreateProject && (
              <button
                onClick={onCreateProject}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                aria-label="Novo projeto"
              >
                + Novo
              </button>
            )}
          </div>
        )}

        {/* Skeleton de loading */}
        {isLoading && (
          <div className="space-y-1">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-8 rounded-lg bg-gray-100 animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Lista vazia */}
        {!isLoading && projects?.length === 0 && !isCollapsed && (
          <p className="px-2 py-3 text-xs text-gray-400 text-center">
            Nenhum projeto ainda
          </p>
        )}

        {/* Projetos */}
        {!isLoading &&
          projects?.map((project) => {
            const isActive = project.id === activeProjectId
            return (
              <button
                key={project.id}
                onClick={() => setActiveProjectId(project.id)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
                title={isCollapsed ? project.name : undefined}
              >
                <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                {!isCollapsed && (
                  <span className="truncate">{project.name}</span>
                )}
              </button>
            )
          })}
      </div>
    </aside>
  )
}
