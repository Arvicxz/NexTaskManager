import type { ReactNode } from 'react'
import { Icon, type IconName } from '../../components/ui/Icon'

const TONES = {
  brand: 'bg-brand-50 text-brand-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  emerald: 'bg-emerald-50 text-emerald-600',
} as const

interface StatCardProps {
  label: string
  icon: IconName
  tone: keyof typeof TONES
  value: ReactNode
  /** Selo ao lado do valor (ex.: percentual, "Requer atenção"). */
  badge?: ReactNode
  /** Linha de rodapé: contexto ou uma barra de progresso. */
  footer?: ReactNode
  highlight?: boolean
}

/** Indicador do topo do dashboard. */
export function StatCard({ label, icon, tone, value, badge, footer, highlight }: StatCardProps) {
  return (
    <div
      className={`rounded-xl border p-5 shadow-card transition-colors ${
        highlight ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        <span className={`rounded-lg p-1.5 ${TONES[tone]}`}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-2xl font-bold tabular-nums text-slate-900">{value}</span>
        {badge}
      </div>
      {footer && <div className="mt-2.5">{footer}</div>}
    </div>
  )
}

export function Pill({ tone, children }: { tone: 'emerald' | 'rose' | 'amber' | 'slate'; children: ReactNode }) {
  const styles = {
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-600',
  }
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${styles[tone]}`}>{children}</span>
  )
}
