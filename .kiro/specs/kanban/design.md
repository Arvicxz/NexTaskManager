# Design Document — Kanban

## Visão Geral

O módulo Kanban implementa o board de 5 colunas com drag-and-drop via @dnd-kit, CRUD de sprints e tarefas, e corrige os bugs do projeto original: delete de card que não chamava API, updateTask que sobrescrevia createdAt, e o `window.reloadKanbanDashboard` global substituído por TanStack Query.

---

## Arquitetura Backend

### Estrutura de Módulos

```
apps/api/src/
  modules/
    sprints/
      sprint.schema.ts
      sprint.service.ts
      sprint.controller.ts
      sprint.routes.ts
    tasks/
      task.schema.ts
      task.service.ts
      task.controller.ts
      task.routes.ts
```

### Schemas de Input

```typescript
// sprint.schema.ts
export const CreateSprintSchema = z.object({
  name: z.string().min(1),
  projectId: z.string().uuid(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export const UpdateSprintSchema = CreateSprintSchema.partial().extend({
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'DONE']).optional(),
})

// task.schema.ts
export const CreateTaskSchema = z.object({
  title: z.string().min(1),
  projectId: z.string().uuid(),
  description: z.string().optional(),
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  sprintId: z.string().uuid().optional(),
  assignedToUserId: z.string().uuid().optional(),
  dueDate: z.string().datetime().optional(),
  // NUNCA incluir createdAt no schema de input
})

export const UpdateTaskSchema = CreateTaskSchema.omit({ projectId: true }).partial()
// Garantia: createdAt não está no schema de update
```

### Serviço de Sprints — Regra de Sprint Ativa

```typescript
// sprint.service.ts
async function startSprint(id: string, projectId: string) {
  const existing = await prisma.sprint.findFirst({
    where: { projectId, status: 'IN_PROGRESS', NOT: { id } },
  })
  if (existing) throw new ConflictError('Já existe uma sprint em andamento neste projeto')
  return prisma.sprint.update({ where: { id }, data: { status: 'IN_PROGRESS' } })
}
```

### Serviço de Tarefas — Proteção do createdAt

```typescript
// task.service.ts
async function updateTask(id: string, data: UpdateTaskInput, updatedByUserId: string) {
  // data já foi validado pelo UpdateTaskSchema que não contém createdAt
  // adicionar explicitamente updatedByUserId e NÃO incluir createdAt
  const { createdAt, ...safeData } = data as any // safety net extra
  return prisma.task.update({
    where: { id },
    data: { ...safeData, updatedByUserId },
  })
}
```

### DELETE /api/tasks/:id — Correção do Bug

```typescript
// task.controller.ts
async function deleteTask(req, reply) {
  const { id } = req.params
  const task = await prisma.task.findUnique({ where: { id } })
  if (!task) return reply.status(404).send({ message: 'Tarefa não encontrada' })
  await prisma.task.delete({ where: { id } })
  return reply.status(204).send()
}
```

O bug original: o frontend não chamava este endpoint. A correção está no frontend (ver abaixo).

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/kanban/
    KanbanBoard.tsx
    KanbanColumn.tsx
    TaskCard.tsx
    TaskModal.tsx
  hooks/
    useKanban.ts
    useSprints.ts
```

### Hook `useKanban`

```typescript
export function useKanban(projectId: string | null, sprintId: string | null) {
  return useQuery({
    queryKey: ['kanban', projectId, sprintId],
    queryFn: () => api.get('/api/tasks', { 
      params: { projectId, sprintId } 
    }).then(r => r.data),
    enabled: !!projectId && !!sprintId,
  })
}
```

### KanbanBoard — Estrutura

```typescript
// 1. Busca sprints do projeto ativo
// 2. Filtra sprint com status IN_PROGRESS
// 3. Busca tarefas da sprint ativa via useKanban
// 4. Agrupa tarefas por status → 5 arrays para as 5 colunas
// 5. Renderiza DndContext com 5 KanbanColumn

const COLUMNS: TaskStatus[] = ['todo', 'doing', 'testing', 'review', 'done']
```

### Drag-and-Drop com @dnd-kit

```typescript
// KanbanBoard.tsx
import { DndContext, DragEndEvent, closestCenter } from '@dnd-kit/core'

function handleDragEnd(event: DragEndEvent) {
  const { active, over } = event
  if (!over || active.id === over.id) return
  
  const taskId = active.id as string
  const newStatus = over.id as TaskStatus  // o id do KanbanColumn é o status
  
  // Optimistic update local
  // Chama PUT /api/tasks/:id { status: newStatus }
  mutateUpdateTask({ id: taskId, status: newStatus })
}

// Substituição do window.reloadKanbanDashboard:
// onSuccess: queryClient.invalidateQueries({ queryKey: ['kanban', projectId, sprintId] })
// onError: reverter optimistic update + toast de erro
```

### TaskCard — Delete (Correção do Bug)

```typescript
// TaskCard.tsx
function handleDelete(taskId: string) {
  // Abre modal de confirmação
  // Ao confirmar:
  await api.delete(`/api/tasks/${taskId}`)  // ← chamada que estava FALTANDO no original
  queryClient.invalidateQueries({ queryKey: ['kanban', projectId, sprintId] })
}
```

### TaskModal

```typescript
// Campos: title, description, priority (select), assignedToUserId (select de membros),
//         dueDate (input date), sprintId (select de sprints do projeto)
// Modo criar: POST /api/tasks
// Modo editar: PUT /api/tasks/:id
// Após submit: invalidateQueries(['kanban', ...])
```

### Mapeamento de Colunas para Labels

```typescript
const COLUMN_LABELS: Record<TaskStatus, string> = {
  todo: 'A Fazer',
  doing: 'Em Andamento',
  testing: 'Testando',
  review: 'Revisão',
  done: 'Concluído',
}
```

---

## Correções de Bugs

| Bug | Causa Original | Correção |
|---|---|---|
| Delete não chama API | Frontend não chamava `DELETE /api/tasks/:id` | Adicionar chamada à API antes de remover do estado |
| updateTask sobrescreve createdAt | Passava todo o body incluindo `createdAt` | Usar `UpdateTaskSchema` que não inclui `createdAt` |
| `window.reloadKanbanDashboard` | Dependência global acoplada | `queryClient.invalidateQueries` após mutações |

---

## Propriedades de Corretude

**Propriedade 1 — createdAt imutável**
Para toda atualização de tarefa via PUT, o `createdAt` no banco deve ser idêntico ao valor antes da atualização.

**Propriedade 2 — Apenas uma sprint IN_PROGRESS**
Para todo projeto, `COUNT(sprints WHERE status = IN_PROGRESS) <= 1` deve ser verdadeiro após qualquer operação.

**Propriedade 3 — Status correto após drag**
Após mover um card da coluna A para a coluna B, o `status` da tarefa no banco deve ser igual ao status da coluna B.
