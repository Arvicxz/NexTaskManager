import { Outlet, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuthStore } from '../store/authStore'

/**
 * Layout principal com sidebar e botão de logout.
 * Renderiza as rotas filhas via <Outlet />.
 */
export function Layout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const clearUser = useAuthStore((s) => s.clearUser)

  async function handleLogout() {
    try {
      await api.post('/api/auth/logout')
    } catch {
      // Ignora erros de rede no logout — limpa estado local de qualquer forma
    } finally {
      clearUser()
      queryClient.clear()
      navigate('/login')
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar */}
      <aside className="flex w-64 flex-col justify-between bg-white shadow-sm">
        <div>
          {/* Logo */}
          <div className="border-b px-6 py-5">
            <span className="text-lg font-bold text-blue-600">TaskFlow</span>
          </div>

          {/* Navegação — será expandida nas próximas specs */}
          <nav className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Em breve
            </p>
          </nav>
        </div>

        {/* Usuário + Logout */}
        <div className="border-t p-4">
          {user && (
            <div className="mb-3">
              <p className="truncate text-sm font-medium text-gray-800">{user.name}</p>
              <p className="truncate text-xs text-gray-500">{user.email}</p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full rounded-lg border border-gray-200 py-2 text-sm text-gray-600 transition hover:bg-gray-50 hover:text-red-600"
            aria-label="Sair da conta"
          >
            Sair
          </button>
        </div>
      </aside>

      {/* Conteúdo principal */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  )
}
