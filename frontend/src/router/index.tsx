import { createBrowserRouter, Navigate } from 'react-router'
import { ProtectedRoute } from '../ProtectedRoute'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import ForgotPasswordPage from '../features/auth/ForgotPasswordPage'
import ResetPasswordPage from '../features/auth/ResetPasswordPage'
import { Layout } from '../components/Layout'
import KanbanPage from '../features/kanban/KanbanPage'
import BacklogPage from '../features/backlog/BacklogPage'
import UsersPage from '../features/users/UsersPage'
import DashboardPage from '../features/dashboard/DashboardPage'
import ReportsPage from '../features/reports/ReportsPage'

// Tabela de rotas do app
export const router = createBrowserRouter([
  // Rotas públicas
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },

  // Rotas protegidas
  {
    path: '/',
    // Exige login e usa o Layout com sidebar e topbar
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    // Páginas exibidas dentro do Layout
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'kanban', element: <KanbanPage /> },
      { path: 'backlog', element: <BacklogPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'users', element: <UsersPage /> },
    ],
  },

  // Fallback
  { path: '*', element: <Navigate to="/login" replace /> },
])
