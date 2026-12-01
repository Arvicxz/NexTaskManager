import type { ReactNode } from 'react'
import { Icon } from '../../components/ui/Icon'

// Props da moldura das telas de autenticação
interface AuthLayoutProps {
  // Título principal da tela
  title: string
  // Texto curto abaixo do título
  description?: ReactNode
  // Conteúdo (normalmente o formulário)
  children: ReactNode
  /** Links abaixo do card (ex.: "Não tem conta? Criar conta"). */
  footer?: ReactNode
}

/** Miniatura decorativa de um quadro Kanban — a assinatura do painel de marca. */
function BoardIllustration() {
  // Colunas fictícias; cada número é a largura (%) da linha do cartão
  const columns = [
    { label: 'A Fazer', cards: [70, 45] },
    { label: 'Em Andamento', cards: [85, 60, 40] },
    { label: 'Concluído', cards: [55] },
  ]
  return (
    <div className="grid grid-cols-3 gap-3" aria-hidden="true">
      {/* Desenha cada coluna com seus cartões */}
      {columns.map((col) => (
        <div key={col.label} className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
          <p className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-brand-100">{col.label}</p>
          <div className="space-y-2">
            {col.cards.map((w, i) => (
              <div key={i} className="rounded-lg bg-white p-2.5 shadow-raised">
                <div className="mb-2 h-1.5 w-8 rounded-full bg-brand-200" />
                <div className="h-1.5 rounded-full bg-slate-200" style={{ width: `${w}%` }} />
                <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Moldura das telas públicas: painel de marca (desktop) + formulário. */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen">
      {/* Painel de marca — só em telas largas */}
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-brand-600 p-10 text-white lg:flex">
        {/* Logo e nome */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white p-1.5">
            <img src="/logo-icon.png" alt="" className="h-full w-full object-contain" />
          </span>
          <span className="text-lg font-bold tracking-tight">NexTask</span>
        </div>

        {/* Ilustração + chamada de marketing */}
        <div className="space-y-8">
          <BoardIllustration />
          <div>
            <p className="text-2xl font-bold leading-snug tracking-tight">
              Planeje sprints, acompanhe o fluxo e entregue no ritmo certo.
            </p>
            <p className="mt-2 text-sm text-brand-100">
              Backlog, quadro Kanban e indicadores da equipe em um só lugar.
            </p>
          </div>
        </div>

        {/* Rodapé do painel */}
        <p className="text-xs text-brand-100/80">NexTask Manager • Scrum &amp; Kanban</p>
      </aside>

      {/* Formulário */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-sm">
          {/* Marca compacta — telas pequenas */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="/logo-icon.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-base font-bold tracking-tight text-slate-900">NexTask</span>
          </div>

          {/* Título e descrição (opcional) */}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {description && <div className="mt-1.5 text-sm text-slate-500">{description}</div>}

          {/* Conteúdo da tela */}
          <div className="mt-7">{children}</div>

          {/* Links do rodapé, se houver */}
          {footer && <div className="mt-6 space-y-2 text-center text-sm text-slate-600">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

/** Mensagem de status/erro dentro dos formulários de autenticação. */
export function AuthAlert({ tone, children }: { tone: 'success' | 'error'; children: ReactNode }) {
  // Cores conforme o tom: verde para sucesso, vermelho para erro
  const styles =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : 'border-rose-200 bg-rose-50 text-rose-700'
  return (
    // Erro é anunciado na hora (alert); sucesso de forma educada (status)
    <div
      className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${styles}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon name={tone === 'success' ? 'check' : 'alert'} className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

// Classe padrão dos links nas telas de autenticação
export const authLink = 'font-semibold text-brand-600 hover:text-brand-700'
