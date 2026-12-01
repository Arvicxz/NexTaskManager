import { Navigate } from 'react-router'
import { useAuth } from './hooks/useAuth'
import { LoadingSpinner } from './components/LoadingSpinner'

// Props: conteúdo protegido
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

  // Ainda verificando a sessão
  if (isLoading) return <LoadingSpinner />
  // Não logado: manda para o login
  if (!user) return <Navigate to="/login" replace />

  // Logado: mostra a rota
  return <>{children}</>
}
