import { createBrowserRouter, Navigate } from 'react-router'
import { ProtectedRoute } from '../ProtectedRoute'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import { Layout } from '../components/Layout'
import { EmptyState } from '../components/EmptyState'
import KanbanPage from '../features/kanban/KanbanPage'
import BacklogPage from '../features/backlog/BacklogPage'
import UsersPage from '../features/users/UsersPage'

// Placeholders — serão substituídos nas specs seguintes
function DashboardPage() {
  return (
    <EmptyState
      title="Selecione um projeto"
      message="Selecione um projeto na barra lateral para começar"
    />
  )
}
function ReportsPage() {
  return <EmptyState title="Relatórios" message="Em breve — spec dashboard-reports" />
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
      // UsersPage já faz o redirect interno para / se não for ADMIN
      { path: 'users', element: <UsersPage /> },
    ],
  },

  // Fallback
  { path: '*', element: <Navigate to="/login" replace /> },
])
