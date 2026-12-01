import { RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { router } from './router'

// Cache do TanStack Query compartilhado pela aplicação
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Não refaz as buscas ao voltar para a aba (padrão global)
      refetchOnWindowFocus: false,
    },
  },
})

/** Raiz do app: provê o cache de dados e as rotas. */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
