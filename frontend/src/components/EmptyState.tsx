interface EmptyStateProps {
  title?: string
  message: string
}

/**
 * Componente de estado vazio — exibido quando nenhum projeto está selecionado
 * ou quando uma lista não tem itens.
 */
export function EmptyState({
  title = 'Nada aqui ainda',
  message,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-64 text-center p-8">
      <div className="text-4xl mb-4">📋</div>
      <h2 className="text-lg font-semibold text-gray-700 mb-1">{title}</h2>
      <p className="text-sm text-gray-500 max-w-xs">{message}</p>
    </div>
  )
}
