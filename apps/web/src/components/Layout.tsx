import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuthStore } from '../store/authStore'
import { Sidebar } from './layout/Sidebar'
import { ProjectModal } from '../features/projects/ProjectModal'

/**
 * Layout principal — Sidebar + área de conteúdo.
 * Gerencia o estado do ProjectModal para que a Sidebar possa abri-lo.
 */
export function Layout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const clearUser = useAuthStore((s) => s.clearUser)
  const [modalOpen, setModalOpen] = useState(false)

  async function handleLogout() {
    try {
      await api.post('/api/auth/logout')
    } catch {
      // Ignora erros de rede — limpa estado local de qualquer forma
    } finally {
      clearUser()
      queryClient.clear()
      navigate('/login')
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar com lista de projetos e navegação */}
      <Sidebar onCreateProject={() => setModalOpen(true)} />

      {/* Área principal */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between bg-white border-b border-gray-200 px-6 py-3">
          <div />
          <div className="flex items-center gap-3">
            {user && (
              <span className="text-sm text-gray-600">
                {user.name}{' '}
                <span className="text-xs text-gray-400">({user.role})</span>
              </span>
            )}
            <button
              onClick={handleLogout}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 hover:text-red-600 transition-colors"
              aria-label="Sair da conta"
            >
              Sair
            </button>
          </div>
        </header>

        {/* Conteúdo da rota ativa */}
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>

      {/* Modal de criação de projeto */}
      <ProjectModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
