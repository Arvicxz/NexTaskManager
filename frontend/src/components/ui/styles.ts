/**
 * Classes compartilhadas de botões e campos de formulário.
 * Use estas constantes em vez de repetir as utilidades em cada tela.
 */

// Base comum a todos os botões (layout, fonte e estado desabilitado)
const buttonBase =
  'inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60'

// Variantes de botão
export const button = {
  primary: `${buttonBase} bg-brand-600 px-4 py-2 text-white shadow-card hover:bg-brand-700`,
  secondary: `${buttonBase} border border-slate-200 bg-white px-4 py-2 text-slate-600 hover:bg-slate-50 hover:text-slate-800`,
  ghost: `${buttonBase} px-4 py-2 text-slate-600 hover:bg-slate-100`,
  danger: `${buttonBase} bg-rose-600 px-4 py-2 text-white shadow-card hover:bg-rose-700`,
  /** Variante compacta para barras de ferramentas e linhas de tabela. */
  sm: {
    primary: `${buttonBase} bg-brand-600 px-3 py-1.5 text-white shadow-card hover:bg-brand-700`,
    secondary: `${buttonBase} border border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-800`,
  },
  /** Ação textual (link-botão) dentro de cards e tabelas. */
  link: 'inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50',
  linkDanger: 'inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50',
  /** Botão só com ícone (precisa de aria-label). */
  icon: 'rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700',
  iconDanger: 'rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600',
}

// Classes de formulário: rótulo, campo, erro e marca de opcional
export const field = {
  label: 'mb-1 block text-xs font-semibold text-slate-700',
  input:
    'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20',
  error: 'mt-1 text-xs text-rose-600',
  optional: 'font-normal text-slate-400',
}

/** Cabeçalho e células de tabelas de dados. */
export const table = {
  wrapper: 'overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card',
  table: 'w-full border-collapse text-left text-sm',
  headRow: 'border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500',
  th: 'px-4 py-3',
  row: 'transition-colors hover:bg-slate-50/70',
  td: 'px-4 py-3.5',
}
