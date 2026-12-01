import { useMemo, useState, type ReactNode } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { useReportTasks } from '../../hooks/useReportTasks'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { button, table } from '../../components/ui/styles'
import { PRIORITY_META, STATUS_META, STATUS_ORDER, isOverdue } from '../../lib/taskMeta'
import type { Task, TaskStatus } from '../../hooks/useKanban'

// ── Helpers ───────────────────────────────────────────────────────────────────

// Formata data no padrão brasileiro; sem data mostra "—"
function formatDate(dateStr: string | null) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('pt-BR')
}

// Converte texto em slug para nome de arquivo (ex.: "Meu Projeto" → "meu-projeto")
function slugify(str: string) {
  return str
    .toLowerCase()
    // Separa e remove os acentos
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // Troca o que não é letra/número por hífen
    .replace(/[^a-z0-9]+/g, '-')
    // Tira hífens das pontas
    .replace(/^-|-$/g, '')
}

// ── CSV Export ────────────────────────────────────────────────────────────────

// Gera e baixa um CSV com as tarefas informadas
function exportCSV(tasks: Task[], projectName: string) {
  // BOM faz o Excel abrir o arquivo como UTF-8 (acentos corretos)
  const BOM = '﻿'
  // Cabeçalho e uma linha por tarefa
  const headers = ['Título', 'Status', 'Prioridade', 'Responsável', 'Vencimento', 'Criado em']
  const rows = tasks.map((t) => [
    t.title,
    STATUS_META[t.status].label,
    PRIORITY_META[t.priority].label,
    t.assignee?.name ?? '',
    formatDate(t.dueDate),
    formatDate(t.createdAt),
  ])

  // Monta o CSV: cada célula entre aspas, com aspas internas duplicadas
  const csvContent =
    BOM +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')

  // Nome do arquivo: nextask-<projeto>-<AAAA-MM-DD>.csv
  const date = new Date().toISOString().slice(0, 10)
  const filename = `nextask-${slugify(projectName)}-${date}.csv`

  // Cria um link temporário, dispara o download e libera a URL
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

// ── Componentes ───────────────────────────────────────────────────────────────

/** Esqueleto exibido enquanto o relatório carrega. */
function ReportsSkeleton() {
  return (
    <div className="space-y-4 p-4 animate-pulse sm:p-6" aria-busy="true" aria-label="Carregando relatório">
      {/* Filtros */}
      <div className="h-28 rounded-xl border border-slate-200 bg-white" />
      {/* Resumo */}
      <div className="grid grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      {/* Tabela */}
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
    </div>
  )
}

/** Botão de filtro que liga/desliga (fica azul quando ativo). */
function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-slate-800'
      }`}
    >
      {children}
    </button>
  )
}

/** Cartão pequeno com um número do resumo. */
function SummaryStat({ label, value, tone = 'text-slate-900' }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-0.5 text-xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

// ── ReportsPage ───────────────────────────────────────────────────────────────

/** Página de relatório: filtra, resume e exporta as tarefas do projeto. */
export default function ReportsPage() {
  // Projeto selecionado na barra lateral
  const { activeProjectId } = useProjectStore()
  // Dados do projeto (usado para o nome)
  const { data: project } = useProject(activeProjectId)
  // Todas as tarefas do projeto
  const { data: tasks = [], isLoading } = useReportTasks(activeProjectId)

  // Filtros selecionados (vazio = todos)
  const [selectedStatuses, setSelectedStatuses] = useState<TaskStatus[]>([])
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([])

  // Responsáveis únicos presentes nas tarefas
  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of tasks) {
      if (t.assignee) map.set(t.assignee.id, t.assignee.name)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [tasks])

  // Filtro client-side — sem re-requisição
  const filteredTasks = useMemo(() => {
    return tasks.filter(
      (t) =>
        (selectedStatuses.length === 0 || selectedStatuses.includes(t.status)) &&
        (selectedAssignees.length === 0 || (t.assignee && selectedAssignees.includes(t.assignee.id)))
    )
  }, [tasks, selectedStatuses, selectedAssignees])

  // Adiciona/remove um status do filtro
  function toggleStatus(s: TaskStatus) {
    setSelectedStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))
  }

  // Adiciona/remove um responsável do filtro
  function toggleAssignee(id: string) {
    setSelectedAssignees((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  // Sem projeto selecionado: pede para escolher um
  if (!activeProjectId) {
    return (
      <EmptyState
        icon="reports"
        title="Selecione um projeto"
        message="Escolha um projeto na barra lateral para ver os relatórios."
      />
    )
  }

  // Carregando: mostra o esqueleto
  if (isLoading) return <ReportsSkeleton />

  // Há algum filtro ligado?
  const filterActive = selectedStatuses.length > 0 || selectedAssignees.length > 0
  const now = new Date()
  // Concluídas e atrasadas dentro do filtro
  const doneCount = filteredTasks.filter((t) => t.status === 'done').length
  const overdueCount = filteredTasks.filter((t) => isOverdue(t, now)).length

  return (
    <div className="space-y-5 p-4 sm:p-6">
      {/* Título só na impressão — na tela ele está na Topbar */}
      <div className="hidden print:block">
        <h2 className="text-xl font-bold text-slate-900">Relatório de tarefas</h2>
        {project && <p className="mt-0.5 text-sm text-slate-500">{project.name}</p>}
      </div>

      {/* Ações */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Filtre as tarefas do projeto e exporte o resultado em CSV ou PDF.
        </p>
        <div className="flex gap-2">
          {/* Abre a impressão do navegador (permite salvar em PDF) */}
          <button type="button" onClick={() => window.print()} className={button.sm.secondary}>
            <Icon name="printer" className="h-4 w-4" />
            Imprimir / PDF
          </button>
          {/* Exporta só as tarefas filtradas; desativado se não houver nenhuma */}
          <button
            type="button"
            onClick={() => exportCSV(filteredTasks, project?.name ?? 'nextask')}
            disabled={filteredTasks.length === 0}
            className={button.sm.primary}
          >
            <Icon name="download" className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Filtros */}
      <section aria-label="Filtros" className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        {/* Filtro por status */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Status</h2>
            {/* "Limpar" só aparece com algum status marcado */}
            {selectedStatuses.length > 0 && (
              <button type="button" onClick={() => setSelectedStatuses([])} className={button.link}>
                Limpar
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {STATUS_ORDER.map((s) => {
              const active = selectedStatuses.includes(s)
              return (
                <FilterChip key={s} active={active} onClick={() => toggleStatus(s)}>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : STATUS_META[s].dot}`}
                    aria-hidden="true"
                  />
                  {STATUS_META[s].label}
                </FilterChip>
              )
            })}
          </div>
        </div>

        {/* Filtro por responsável (só se houver tarefas atribuídas) */}
        {assigneeOptions.length > 0 && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Responsável</h2>
              {/* "Limpar" só aparece com algum responsável marcado */}
              {selectedAssignees.length > 0 && (
                <button type="button" onClick={() => setSelectedAssignees([])} className={button.link}>
                  Limpar
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {assigneeOptions.map((a) => (
                <FilterChip key={a.id} active={selectedAssignees.includes(a.id)} onClick={() => toggleAssignee(a.id)}>
                  {a.name}
                </FilterChip>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Resumo do recorte */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <SummaryStat label={filterActive ? 'Tarefas (filtro)' : 'Tarefas'} value={filteredTasks.length} />
        <SummaryStat label="Concluídas" value={doneCount} tone="text-emerald-600" />
        {/* Atrasadas em vermelho quando houver alguma */}
        <SummaryStat
          label="Atrasadas"
          value={overdueCount}
          tone={overdueCount > 0 ? 'text-rose-600' : 'text-slate-900'}
        />
      </div>

      {/* Tabela — visível no print também */}
      <div className={table.wrapper}>
        <table className={table.table}>
          {/* Legenda para leitores de tela */}
          <caption className="sr-only">
            {filteredTasks.length} tarefas{filterActive ? ' (filtro ativo)' : ''}
          </caption>
          <thead>
            <tr className={table.headRow}>
              <th scope="col" className={table.th}>Título</th>
              <th scope="col" className={table.th}>Status</th>
              <th scope="col" className={table.th}>Prioridade</th>
              <th scope="col" className={table.th}>Responsável</th>
              <th scope="col" className={table.th}>Vencimento</th>
              <th scope="col" className={table.th}>Criado em</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* Vazio: projeto sem tarefas ou filtro sem resultado */}
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                  {tasks.length === 0
                    ? 'Este projeto ainda não tem tarefas.'
                    : 'Nenhuma tarefa corresponde aos filtros aplicados.'}
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => {
                // Tarefa com prazo vencido?
                const overdue = isOverdue(task, now)
                return (
                  <tr key={task.id} className={table.row}>
                    {/* Título */}
                    <td className={`${table.td} max-w-xs truncate font-medium text-slate-800`} title={task.title}>
                      {task.title}
                    </td>
                    {/* Status */}
                    <td className={`${table.td} whitespace-nowrap text-slate-600`}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${STATUS_META[task.status].dot}`} aria-hidden="true" />
                        {STATUS_META[task.status].label}
                      </span>
                    </td>
                    {/* Prioridade */}
                    <td className={`${table.td} whitespace-nowrap`}>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_META[task.priority].badge}`}
                      >
                        {PRIORITY_META[task.priority].label}
                      </span>
                    </td>
                    {/* Responsável (avatar some na impressão) */}
                    <td className={`${table.td} whitespace-nowrap text-slate-600`}>
                      {task.assignee ? (
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden="true" className="print:hidden">
                            <Avatar name={task.assignee.name} size="xs" />
                          </span>
                          {task.assignee.name}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    {/* Vencimento (vermelho se atrasada) */}
                    <td
                      className={`${table.td} whitespace-nowrap tabular-nums ${
                        overdue ? 'font-semibold text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      {formatDate(task.dueDate)}
                      {overdue && <span className="sr-only"> (atrasada)</span>}
                    </td>
                    {/* Data de criação */}
                    <td className={`${table.td} whitespace-nowrap tabular-nums text-slate-500`}>
                      {formatDate(task.createdAt)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
