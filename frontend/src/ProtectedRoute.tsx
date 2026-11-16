import { Navigate } from 'react-router'
import { useAuth } from './hooks/useAuth'
import { LoadingSpinner } from './components/LoadingSpinner'

interface ProtectedRouteProps {
  children: React.ReactNode
}

/**
 * Envolve rotas que exigem autenticação.
 * - Enquanto carrega: exibe spinner
 * - Sem usuário: redireciona para /login
 * - Com usuário: renderiza children normalmente
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth()

  if (isLoading) return <LoadingSpinner />
  if (!user) return <Navigate to="/login" replace />

  return <>{children}</>
}
