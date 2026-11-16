# Design Document — Backlog

## Visão Geral

A página de Backlog é a visão de planejamento do NexTask Manager. Exibe sprints com suas tarefas em listas expansíveis. CRUD de sprints e tarefas é feito via modais, com as mesmas APIs do módulo Kanban. A ação crítica é "Iniciar Sprint", que transiciona de PLANNED para IN_PROGRESS e invalida o cache do Kanban automaticamente.

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/backlog/
    BacklogPage.tsx
    SprintCard.tsx
    TaskRow.tsx
    SprintFormModal.tsx   ← criar/editar sprint
    SprintDeleteModal.tsx ← confirmação com aviso de tarefas
  hooks/
    useBacklog.ts         ← combina sprints + tarefas
```

### Hook `useBacklog`

```typescript
// Composição de queries:
// 1. useQuery(['sprints', projectId]) → GET /api/sprints?projectId=
// 2. Para cada sprint, as tarefas são buscadas via useQuery(['tasks', projectId, sprintId])
//    Alternativa: buscar todas as tarefas do projeto e filtrar client-side

// Opção recomendada: uma única query para tarefas do projeto sem filtro de sprint,
// depois agrupar client-side para evitar N+1 queries:
export function useBacklog(projectId: string | null) {
  const sprints = useQuery({
    queryKey: ['sprints', projectId],
    queryFn: () => api.get('/api/sprints', { params: { projectId } }).then(r => r.data),
    enabled: !!projectId,
  })

  const tasks = useQuery({
    queryKey: ['tasks', 'backlog', projectId],
    queryFn: () => api.get('/api/tasks', { params: { projectId, take: 500 } }).then(r => r.data),
    enabled: !!projectId,
  })

  // Agrupa tasks por sprintId client-side
  const tasksBySprintId = useMemo(() => groupBy(tasks.data ?? [], t => t.sprintId ?? 'backlog'), [tasks.data])

  return { sprints, tasks, tasksBySprintId }
}
```

### SprintCard

```typescript
// Estado local: isExpanded (default: true para IN_PROGRESS, false para DONE)
// Props: sprint, tasks[], onEdit, onDelete, onStart

// Renderiza:
// - Header: nome, período, badge status, contagem de tarefas, botões ação
// - Body (se expanded): lista de TaskRow + botão "Nova Tarefa"

// Lógica do botão "Iniciar Sprint":
// - Visível apenas se status === 'PLANNED'
// - Desabilitado se já houver sprint IN_PROGRESS no projeto
```

### Ação "Iniciar Sprint"

```typescript
async function handleStartSprint(sprintId: string) {
  await api.put(`/api/sprints/${sprintId}`, { status: 'IN_PROGRESS' })
  // Invalida ambas as queries para sincronizar Backlog e Kanban:
  queryClient.invalidateQueries({ queryKey: ['sprints', projectId] })
  queryClient.invalidateQueries({ queryKey: ['project', projectId] })  // Kanban usa isso
  queryClient.invalidateQueries({ queryKey: ['kanban', projectId] })
}
```

### Confirmação ao Deletar Sprint com Tarefas

```typescript
// SprintDeleteModal exibe:
// - Se tasks.length > 0: "Esta sprint contém X tarefas. Ao deletar, as tarefas serão removidas da sprint mas permanecerão no projeto."
// - Botões: Cancelar / Confirmar Exclusão
```

### TaskRow

```typescript
// Props: task, onEdit, onDelete
// Exibe: título, badge prioridade (cor por nível), responsável, dueDate formatado
// Indicador de atraso: dueDate < today && status !== 'done' → ícone vermelho
// Hover: mostra botões Editar / Deletar
```

### Badges de Status da Sprint

```typescript
const SPRINT_STATUS_LABELS: Record<SprintStatus, { label: string; color: string }> = {
  PLANNED: { label: 'Planejado', color: 'bg-gray-100 text-gray-700' },
  IN_PROGRESS: { label: 'Em Andamento', color: 'bg-blue-100 text-blue-700' },
  DONE: { label: 'Concluído', color: 'bg-green-100 text-green-700' },
}
```

---

## Fluxo de Invalidação

```
Ação: Iniciar Sprint
  → PUT /api/sprints/:id { status: IN_PROGRESS }
  → Backend valida: só 1 ativa por projeto (HTTP 409 se já existir)
  → Success:
    → invalidateQueries(['sprints', projectId])   → Backlog atualiza
    → invalidateQueries(['project', projectId])   → Dashboard atualiza  
    → invalidateQueries(['kanban', projectId, '*']) → Kanban passa a mostrar tarefas

Ação: Criar/Editar Tarefa no Backlog
  → POST ou PUT /api/tasks
  → invalidateQueries(['tasks', 'backlog', projectId])

Ação: Deletar Sprint
  → DELETE /api/sprints/:id
  → invalidateQueries(['sprints', projectId])
  → invalidateQueries(['tasks', 'backlog', projectId])
```

---

## Propriedades de Corretude

**Propriedade 1 — Sprint Ativa Única**
Após iniciar uma sprint, não deve existir mais de uma sprint com status IN_PROGRESS no mesmo projeto.

**Propriedade 2 — Sincronização Kanban**
Após iniciar uma sprint no Backlog, o Kanban deve exibir as tarefas dessa sprint sem recarregamento manual.
