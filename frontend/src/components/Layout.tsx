import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuthStore } from '../store/authStore'
import { Sidebar } from './layout/Sidebar'
import { Topbar } from './layout/Topbar'
import { Toaster } from './ui/Toaster'
import { ProjectModal } from '../features/projects/ProjectModal'

/**
 * Layout principal — Sidebar (fixa no desktop, drawer no mobile) + Topbar + conteúdo.
 * Gerencia o estado do ProjectModal para que a Sidebar possa abri-lo.
 */
export function Layout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const queryClient = useQueryClient()
  const clearUser = useAuthStore((s) => s.clearUser)
  // Controla o modal de novo projeto
  const [modalOpen, setModalOpen] = useState(false)
  // Controla o menu lateral no mobile
  const [menuOpen, setMenuOpen] = useState(false)

  // Fecha o drawer ao trocar de rota
  useEffect(() => setMenuOpen(false), [pathname])

  // Esc fecha o drawer no mobile
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  // Sai da conta: avisa o servidor, limpa o estado e vai para o login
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
    <div className="flex min-h-screen">
      {/* Overlay do drawer (mobile) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Menu lateral */}
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onCreateProject={() => setModalOpen(true)}
        onLogout={handleLogout}
      />

      {/* Coluna principal: barra do topo + página atual */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />

        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* Modal de novo projeto e avisos (toasts) */}
      <ProjectModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <Toaster />
    </div>
  )
}
