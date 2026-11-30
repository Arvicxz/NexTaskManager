import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}

/** Superfície padrão: fundo branco, borda slate-200, sombra sutil. */
export function Card({ children, className = '', as: Tag = 'section' }: CardProps) {
  return (
    <Tag className={`rounded-xl border border-slate-200 bg-white p-5 shadow-card ${className}`}>
      {children}
    </Tag>
  )
}

interface CardHeaderProps {
  title: string
  description?: string
  action?: ReactNode
}

export function CardHeader({ title, description, action }: CardHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  )
}
