import { createBrowserRouter } from 'react-router'
import { ProtectedRoute } from '../ProtectedRoute'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import { Layout } from '../components/Layout'
import { EmptyState } from '../components/EmptyState'

// Placeholders — serão substituídos nas specs seguintes
function DashboardPage() {
  return (
    <EmptyState
      title="Selecione um projeto"
      message="Selecione um projeto na barra lateral para começar"
    />
  )
}
function KanbanPage() {
  return <EmptyState title="Kanban" message="Em breve — spec kanban" />
}
function BacklogPage() {
  return <EmptyState title="Backlog" message="Em breve — spec backlog" />
}
function ReportsPage() {
  return <EmptyState title="Relatórios" message="Em breve — spec dashboard-reports" />
}
function UsersPage() {
  return <EmptyState title="Usuários" message="Em breve — spec comments-users" />
}

export const router = createBrowserRouter([
  // Rotas públicas
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },

  // Rotas protegidas
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'kanban', element: <KanbanPage /> },
      { path: 'backlog', element: <BacklogPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'users', element: <UsersPage /> },
    ],
  },

  // Fallback
  { path: '*', element: <LoginPage /> },
])
