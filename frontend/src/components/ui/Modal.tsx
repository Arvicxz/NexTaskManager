import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

// Larguras máximas disponíveis do modal
const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
} as const

// Props do modal
interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  size?: keyof typeof SIZES
  /** Botões do rodapé, alinhados à direita. */
  footer?: ReactNode
  /** Bloqueia Esc/clique fora enquanto uma ação está em andamento. */
  busy?: boolean
  children?: ReactNode
}

/**
 * Diálogo modal padrão: overlay, cabeçalho com fechar, Esc e clique fora fecham,
 * foco vai para o diálogo ao abrir e volta para quem o abriu ao fechar.
 */
export function Modal({ open, onClose, title, description, size = 'md', footer, busy, children }: ModalProps) {
  // Id único para ligar o título ao diálogo (acessibilidade)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  // Refs para o listener de Esc sempre ver os valores atuais sem re-registrar
  const latest = useRef({ onClose, busy })
  latest.current = { onClose, busy }

  // Ao abrir: move o foco e escuta o Esc; ao fechar: devolve o foco
  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    // Foca o primeiro campo, se houver; senão, o próprio diálogo
    const firstField = dialogRef.current?.querySelector<HTMLElement>('input:not([readonly]), select, textarea')
    ;(firstField ?? dialogRef.current)?.focus()

    // Esc fecha, a menos que esteja ocupado
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previouslyFocused?.focus?.()
    }
  }, [open])

  // Fechado: não renderiza nada
  if (!open) return null

  return (
    // Fundo escuro: clique fora do diálogo fecha (se não ocupado)
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-raised focus:outline-none ${SIZES[size]}`}
      >
        {/* Cabeçalho: título, descrição e botão fechar */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-bold text-slate-900">
              {title}
            </h2>
            {description && <div className="mt-0.5 text-xs text-slate-500">{description}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="-mr-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Fechar"
          >
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo com rolagem própria */}
        {children && <div className="overflow-y-auto p-5">{children}</div>}

        {/* Rodapé com os botões de ação */}
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
