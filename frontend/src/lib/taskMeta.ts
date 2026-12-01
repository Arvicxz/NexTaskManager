import type { TaskPriority, TaskStatus } from '../hooks/useKanban'

/**
 * Metadados visuais compartilhados de status e prioridade de tarefas.
 * Fonte única para Dashboard, Kanban e demais telas manterem as mesmas cores.
 */

// Ordem das colunas do fluxo, da esquerda para a direita
export const STATUS_ORDER: TaskStatus[] = ['backlog', 'todo', 'doing', 'testing', 'review', 'done']

/** Status que contam como trabalho em andamento (já saiu de "A Fazer" e não terminou). */
export const IN_FLOW_STATUSES: TaskStatus[] = ['doing', 'testing', 'review']

// Rótulo e cores (bolinha e barra) de cada status
export const STATUS_META: Record<TaskStatus, { label: string; dot: string; bar: string }> = {
  backlog: { label: 'Backlog', dot: 'bg-slate-300', bar: 'bg-slate-300' },
  todo: { label: 'A Fazer', dot: 'bg-slate-400', bar: 'bg-slate-400' },
  doing: { label: 'Em Andamento', dot: 'bg-brand-600', bar: 'bg-brand-600' },
  testing: { label: 'Testando', dot: 'bg-sky-500', bar: 'bg-sky-500' },
  review: { label: 'Revisão', dot: 'bg-amber-500', bar: 'bg-amber-400' },
  done: { label: 'Concluído', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
}

// Rótulo e cores (selo e bolinha) de cada prioridade
export const PRIORITY_META: Record<TaskPriority, { label: string; badge: string; dot: string }> = {
  high: { label: 'Alta', badge: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  medium: { label: 'Média', badge: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  low: { label: 'Baixa', badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
}

/** Atrasada: tem prazo, não está concluída e o prazo já passou. */
export function isOverdue(task: { dueDate: string | null; status: TaskStatus }, now = new Date()) {
  return !!task.dueDate && task.status !== 'done' && new Date(task.dueDate) < now
}

// Formatador de data curta (dia e mês) em pt-BR, criado uma vez
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })

/** "04 dez" — formato curto para cards e resumos. */
export function formatShortDate(iso: string) {
  // Remove o ponto da abreviação do mês ("dez." -> "dez")
  return shortDate.format(new Date(iso)).replace('.', '')
}
