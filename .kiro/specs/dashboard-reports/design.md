# Design Document — Dashboard e Relatórios

## Visão Geral

O Dashboard consome o Fat GET de projetos (já implementado na spec projects) e renderiza componentes visuais de métricas. Os Relatórios adicionam filtros client-side e exportação para PDF e CSV. Todo o cache é gerenciado pelo TanStack Query — sem `MemoryCache` manual.

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/dashboard/
    DashboardPage.tsx
    ProgressBar.tsx
    MetricCards.tsx
    WorkloadList.tsx
    AlertList.tsx
  features/reports/
    ReportsPage.tsx
    TaskFilters.tsx
    ExportButtons.tsx
  hooks/
    useProject.ts     ← Fat GET (compartilhado com outros módulos)
    useReportTasks.ts ← tarefas para relatórios (sem paginação agressiva)
```

### DashboardPage

```typescript
export function DashboardPage() {
  const { activeProjectId } = useProjectStore()
  const { data, isLoading } = useProject(activeProjectId)

  if (isLoading) return <DashboardSkeleton />
  if (!activeProjectId) return <EmptyState message="Selecione um projeto" />

  return (
    <div>
      <ProgressBar
        done={data.taskCountsByStatus.find(s => s.status === 'done')?._count ?? 0}
        total={data.taskCountsByStatus.reduce((acc, s) => acc + s._count, 0)}
      />
      <MetricCards counts={data.taskCountsByStatus} />
      <WorkloadList workload={data.workloadByResponsible} />
      <AlertList overdueCount={data.overdueCount} tasks={data.tasks} />
    </div>
  )
}
```

O `useProject` já tem `refetchOnWindowFocus: true` definido no hook base (spec projects).

### ProgressBar

```typescript
// Cálculo: (done / total) * 100, arredondado para inteiro
// total === 0 → exibe 0% (sem divisão por zero)
// Props: done: number, total: number
// Renderiza: barra HTML nativa ou div com width% + texto "X% concluído"
```

### MetricCards

```typescript
// Props: counts: Array<{ status: TaskStatus, _count: number }>
// Renderiza 6 cards (um por status)
// Cada card: label em PT-BR, número, cor de fundo por status
const STATUS_COLORS: Record<TaskStatus, string> = {
  backlog: 'bg-gray-50',
  todo: 'bg-blue-50',
  doing: 'bg-yellow-50',
  testing: 'bg-purple-50',
  review: 'bg-orange-50',
  done: 'bg-green-50',
}
```

### WorkloadList

```typescript
// Props: workload: Array<{ responsible: string | null, _count: number }>
// Ordena por _count desc
// Filtra null/undefined (tarefas sem responsável → "Não atribuído")
```

### AlertList

```typescript
// Usa overdueCount do Fat GET para o número
// Para listar quais tarefas estão atrasadas, usa query separada ou dados já buscados
// Exibe tarefas high priority separadamente
```

---

## ReportsPage

### Fluxo de Filtros

```typescript
// Estado local: selectedStatuses: string[], selectedResponsibles: string[]
// Dados: todas as tarefas do projeto via useReportTasks(projectId)
// Filtro client-side (sem re-requisição):
const filteredTasks = useMemo(() => {
  return tasks.filter(t =>
    (selectedStatuses.length === 0 || selectedStatuses.includes(t.status)) &&
    (selectedResponsibles.length === 0 || selectedResponsibles.includes(t.responsible ?? ''))
  )
}, [tasks, selectedStatuses, selectedResponsibles])
```

### Exportar PDF

```typescript
function exportPDF() {
  window.print()
}
// CSS @media print no App.css ou no componente:
// - Oculta: sidebar, header, botões, filtros (.no-print)
// - Mostra apenas: tabela de tarefas
```

### Exportar CSV

```typescript
function exportCSV(tasks: Task[], projectName: string) {
  const BOM = '\uFEFF'  // UTF-8 BOM para compatibilidade com Excel
  const headers = ['Título', 'Status', 'Prioridade', 'Responsável', 'Data de Vencimento', 'Criado Em']
  const rows = tasks.map(t => [
    t.title,
    t.status,
    t.priority,
    t.responsible ?? '',
    t.dueDate ? formatDate(t.dueDate) : '',
    formatDate(t.createdAt),
  ])
  
  const csvContent = BOM + [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')
  
  const date = new Date().toISOString().slice(0, 10)
  const filename = `taskflow-${slugify(projectName)}-${date}.csv`
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
```

---

## Eliminação do MemoryCache

O projeto original tinha um `MemoryCache` manual com TTL para evitar requisições redundantes. Com TanStack Query, o cache é automático:

| Comportamento | MemoryCache original | TanStack Query |
|---|---|---|
| Cache em memória | Manual com Map | Automático |
| Invalidação | Manual ao salvar | `invalidateQueries` |
| Refetch ao focar aba | Não implementado | `refetchOnWindowFocus: true` |
| Stale time | TTL manual | `staleTime` configurável |

---

## Propriedades de Corretude

Não se aplica — módulo de visualização/agregação sem lógica de negócio com propriedades universais testáveis via PBT.
