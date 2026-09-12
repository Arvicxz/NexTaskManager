import { createBrowserRouter } from 'react-router'
import { ProtectedRoute } from '../ProtectedRoute'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import { Layout } from '../components/Layout'

// Placeholder para o dashboard — será substituído na spec kanban/dashboard
function DashboardPage() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      <p className="mt-2 text-gray-600">Bem-vindo ao TaskFlow.</p>
    </div>
  )
}

export const router = createBrowserRouter([
  // Rotas públicas
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },

  // Rotas protegidas — envolvidas pelo ProtectedRoute dentro do Layout
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
    ],
  },

  // Fallback — redireciona para login
  { path: '*', element: <LoginPage /> },
])
