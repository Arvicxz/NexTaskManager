# Plano de Implementação: Kanban

## Visão Geral

Implementação do board Kanban com 5 colunas, drag-and-drop (@dnd-kit), CRUD de sprints e tarefas. Corrige os 3 bugs críticos do projeto original: delete não chamava API, updateTask sobrescrevia createdAt, e window.reloadKanbanDashboard global.

## Tarefas

- [ ] 1. Implementar módulo de sprints (Backend)
  - [ ] 1.1 Criar `apps/api/src/modules/sprints/sprint.schema.ts` com schemas Zod
    - `CreateSprintSchema`: name, projectId (uuid), startDate?, endDate?
    - `UpdateSprintSchema`: todos os campos opcionais + status (enum PLANNED/IN_PROGRESS/DONE)?
    - _Requisitos: 2.1, 3.1_

  - [ ] 1.2 Criar `apps/api/src/modules/sprints/sprint.service.ts` com funções CRUD
    - `getSprintsByProject(projectId)`: lista sprints do projeto
    - `createSprint(data, userId)`: cria com status PLANNED independentemente do input
    - `updateSprint(id, data)`: se status = IN_PROGRESS, valida unicidade — HTTP 409 se já existir outra ativa
    - `deleteSprint(id)`: deleta (cascade desassocia tarefas)
    - _Requisitos: 1.1, 2.2, 3.2, 3.3, 4.1_

  - [ ] 1.3 Criar `apps/api/src/modules/sprints/sprint.controller.ts` com handlers HTTP
    - `listSprints`: valida projectId obrigatório (400 se ausente), retorna lista
    - `createSprint`: retorna 201
    - `updateSprint`: trata ConflictError → 409
    - `deleteSprint`: retorna 204
    - _Requisitos: 1.3, 2.3, 3.4, 4.3_

  - [ ] 1.4 Criar `apps/api/src/modules/sprints/sprint.routes.ts` com os 4 endpoints
    - GET /api/sprints
    - POST /api/sprints
    - PUT /api/sprints/:id
    - DELETE /api/sprints/:id
    - _Requisitos: 1.1, 2.1, 3.1, 4.1_

- [ ] 2. Implementar módulo de tarefas (Backend)
  - [ ] 2.1 Criar `apps/api/src/modules/tasks/task.schema.ts` com schemas Zod
    - `CreateTaskSchema`: title, projectId, description?, status?, priority?, sprintId?, assignedToUserId?, dueDate?
    - `UpdateTaskSchema`: como CreateTaskSchema mas sem projectId, todos opcionais — SEM createdAt
    - _Requisitos: 6.1, 7.1_

  - [ ] 2.2 Criar `apps/api/src/modules/tasks/task.service.ts` com funções CRUD
    - `getTasks(filters)`: paginação com page/take, filtra por projectId/sprintId/status
    - `createTask(data, userId)`: define userId = criador, NUNCA aceita createdAt do cliente
    - `updateTask(id, data, updatedByUserId)`: SEM createdAt no objeto de update, define updatedByUserId
    - `deleteTask(id)`: verifica existência (404), deleta (cascade para comments)
    - _Requisitos: 5.1, 5.2, 6.2, 6.3, 7.2, 7.3, 8.1, 8.4_

  - [ ] 2.3 Criar `apps/api/src/modules/tasks/task.controller.ts` com handlers HTTP
    - `listTasks`: valida projectId obrigatório, retorna dados paginados com metadata
    - `createTask`: retorna 201
    - `updateTask`: retorna 200 ou 404
    - `deleteTask`: retorna 204 ou 404 (CORREÇÃO: este endpoint deve realmente deletar)
    - _Requisitos: 5.3, 6.4, 7.4, 7.5, 8.3, 8.4_

  - [ ] 2.4 Criar `apps/api/src/modules/tasks/task.routes.ts` com os 4 endpoints
    - GET /api/tasks
    - POST /api/tasks
    - PUT /api/tasks/:id
    - DELETE /api/tasks/:id
    - _Requisitos: 5.1, 6.1, 7.1, 8.1_

  - [ ] 2.5 Registrar `sprintRoutes` e `taskRoutes` no `app.ts`
    - _Requisitos: 1.1, 5.1_

- [ ] 3. Checkpoint backend — Verificar endpoints de sprints e tarefas
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

- [ ] 4. Implementar hooks do Kanban (Frontend)
  - [ ] 4.1 Criar `apps/web/src/hooks/useSprints.ts` com TanStack Query buscando `GET /api/sprints`
    - `queryKey: ['sprints', projectId]`, `enabled: !!projectId`
    - _Requisitos: 9.1_

  - [ ] 4.2 Criar `apps/web/src/hooks/useKanban.ts` com TanStack Query buscando tarefas da sprint ativa
    - `queryKey: ['kanban', projectId, sprintId]`, `enabled: !!projectId && !!sprintId`
    - _Requisitos: 9.3_

- [ ] 5. Implementar KanbanBoard e colunas
  - [ ] 5.1 Criar `apps/web/src/features/kanban/KanbanColumn.tsx` com coluna droppable do @dnd-kit
    - Usa `useDroppable` do @dnd-kit/core
    - Props: status (TaskStatus), label (string), tasks (Task[])
    - _Requisitos: 9.1, 11.1_

  - [ ] 5.2 Criar `apps/web/src/features/kanban/TaskCard.tsx` com card draggable
    - Usa `useDraggable` do @dnd-kit/core
    - Exibe: título, badge de prioridade (colorido), responsável, dueDate
    - Indicador visual de atraso quando `dueDate < today && status !== 'done'`
    - Ao clicar: abre TaskModal em modo edição
    - Botão de delete (no hover) com modal de confirmação
    - DELETE /api/tasks/:id — CORREÇÃO DO BUG ORIGINAL
    - Após delete: `invalidateQueries(['kanban', projectId, sprintId])`
    - _Requisitos: 10.1, 10.2, 10.3, 13.1, 13.2, 13.3, 13.4_

  - [ ] 5.3 Criar `apps/web/src/features/kanban/KanbanBoard.tsx` com DndContext e 5 colunas
    - Busca sprints, filtra a sprint IN_PROGRESS
    - Busca tarefas da sprint ativa via `useKanban`
    - Agrupa tarefas por status → 5 arrays
    - `handleDragEnd`: chama PUT /api/tasks/:id com novo status
    - Após sucesso: `invalidateQueries(['kanban', ...])` — SUBSTITUIÇÃO do window.reloadKanbanDashboard
    - Após erro: reverter estado + toast de erro
    - Estado vazio quando não há sprint IN_PROGRESS
    - _Requisitos: 9.1, 9.2, 9.3, 9.4, 11.1, 11.2, 11.3, 11.4_

- [ ] 6. Implementar TaskModal
  - [ ] 6.1 Criar `apps/web/src/features/kanban/TaskModal.tsx` para criar e editar tarefas
    - Campos: título, descrição, prioridade (select), responsável (select membros), dueDate, sprint
    - Modo criar: POST /api/tasks
    - Modo editar: PUT /api/tasks/:id, pré-popula campos
    - Após sucesso: fechar modal + `invalidateQueries(['kanban', ...])`
    - Seção de comentários (CommentSection) quando em modo edição — implementada na spec comments-users
    - _Requisitos: 12.1, 12.2, 12.3, 12.4_

- [ ] 7. Checkpoint final — Verificar board Kanban completo
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- O `UpdateTaskSchema` NUNCA deve incluir `createdAt` — proteção em camada dupla (schema + service)
- A substituição do `window.reloadKanbanDashboard` é obrigatória — sem globals

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2"] },
    { "id": 2, "tasks": ["1.3", "2.3"] },
    { "id": 3, "tasks": ["1.4", "2.4"] },
    { "id": 4, "tasks": ["2.5", "4.1", "4.2"] },
    { "id": 5, "tasks": ["5.1", "5.2"] },
    { "id": 6, "tasks": ["5.3"] },
    { "id": 7, "tasks": ["6.1"] }
  ]
}
```
