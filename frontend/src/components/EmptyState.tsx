import type { ReactNode } from 'react'
import { Icon, type IconName } from './ui/Icon'

// Props: título, mensagem, ícone e ação opcional (ex.: botão)
interface EmptyStateProps {
  title?: string
  message: string
  icon?: IconName
  action?: ReactNode
}

/**
 * Componente de estado vazio — exibido quando nenhum projeto está selecionado
 * ou quando uma lista não tem itens.
 */
export function EmptyState({
  title = 'Nada aqui ainda',
  message,
  icon = 'kanban',
  action,
}: EmptyStateProps) {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center p-8 text-center">
      {/* Ícone em destaque */}
      <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-brand-600 shadow-card">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      {/* Título e mensagem */}
      <h2 className="mb-1 text-base font-semibold text-slate-900">{title}</h2>
      <p className="max-w-xs text-sm text-slate-500">{message}</p>
      {/* Ação opcional, só se informada */}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
