# Requirements Document — Kanban

## Introdução

Esta spec cobre o board Kanban do NexTask Manager e os endpoints de sprints e tarefas que o alimentam. O board exibe as tarefas da sprint ativa (IN_PROGRESS) do projeto selecionado em 5 colunas. Drag-and-drop move tarefas entre colunas. CRUD completo de tarefas e sprints é implementado, corrigindo os bugs do projeto original: delete de card não chamava API, updateTask sobrescrevia createdAt, e window.reloadKanbanDashboard global.

---

## Glossário

- **Sprint Ativa**: sprint com status `IN_PROGRESS` no projeto ativo
- **Coluna Kanban**: uma das 5 colunas mapeadas por `TaskStatus`: `todo`, `doing`, `testing`, `review`, `done`
- **TaskCard**: componente que representa uma tarefa no board Kanban
- **KanbanBoard**: componente principal com as 5 colunas e drag-and-drop
- **useKanban**: hook TanStack Query que busca dados do projeto ativo para alimentar o board
- **DnD**: drag-and-drop com @dnd-kit/core

---

## Requisitos

### Requisito 1 — Listagem de Sprints (Backend)

**User Story:** As the frontend, I want to list sprints for a project so that I can display them in the Kanban and Backlog views.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/sprints?projectId=` e retornar as sprints do projeto especificado.
2. THE system SHALL requerer autenticação.
3. WHEN `projectId` não for fornecido, THE system SHALL retornar HTTP 400.

---

### Requisito 2 — Criação de Sprint (Backend)

**User Story:** As a MANAGER or ADMIN, I want to create a sprint so that tasks can be organized into time-boxed iterations.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/sprints` com body `{ name, projectId, startDate?, endDate? }` validado por schema Zod.
2. THE system SHALL criar a sprint com `status: PLANNED` independentemente do que o cliente enviar.
3. WHEN a sprint for criada, THE system SHALL retornar HTTP 201 com os dados da sprint.

---

### Requisito 3 — Atualização de Sprint (Backend)

**User Story:** As a MANAGER or ADMIN, I want to update a sprint's details or start it, so that the team can begin working within the sprint.

#### Critérios de Aceitação

1. THE system SHALL aceitar `PUT /api/sprints/:id` com body `{ name?, startDate?, endDate?, status? }`.
2. WHEN `status` for `IN_PROGRESS`, THE system SHALL verificar se já existe outra sprint com `status: IN_PROGRESS` no mesmo `projectId`.
3. WHEN já existir uma sprint `IN_PROGRESS` no projeto, THE system SHALL retornar HTTP 409 com mensagem de erro.
4. WHEN a atualização for bem-sucedida, THE system SHALL retornar HTTP 200 com a sprint atualizada.

---

### Requisito 4 — Exclusão de Sprint (Backend)

**User Story:** As a MANAGER or ADMIN, I want to delete a sprint so that I can clean up planned sprints that are no longer needed.

#### Critérios de Aceitação

1. THE system SHALL aceitar `DELETE /api/sprints/:id` e deletar a sprint.
2. THE system SHALL deixar o Prisma cascade desassociar ou deletar as tarefas relacionadas (definir comportamento: `sprintId` vira `null`).
3. WHEN a exclusão for bem-sucedida, THE system SHALL retornar HTTP 204.

---

### Requisito 5 — Listagem de Tarefas (Backend)

**User Story:** As the frontend, I want to list tasks with filters and pagination so that large projects don't overload the UI.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/tasks` com parâmetros de query: `projectId` (obrigatório), `sprintId` (opcional), `status` (opcional), `page` (padrão 1), `take` (padrão 50).
2. THE system SHALL retornar as tarefas paginadas com metadados `{ data: Task[], total, page, take }`.
3. WHEN `projectId` não for fornecido, THE system SHALL retornar HTTP 400.

---

### Requisito 6 — Criação de Tarefa (Backend)

**User Story:** As a user, I want to create a task so that work items are tracked in the system.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/tasks` com body `{ title, projectId, description?, status?, priority?, sprintId?, assignedToUserId?, dueDate? }` validado por schema Zod.
2. THE system SHALL definir `userId` como `req.session.user.id` (criador).
3. THE system NÃO SHALL aceitar `createdAt` do cliente — o banco define o valor via `@default(now())`.
4. WHEN a tarefa for criada, THE system SHALL retornar HTTP 201 com os dados da tarefa.

---

### Requisito 7 — Atualização de Tarefa (Backend)

**User Story:** As a user, I want to update a task's fields without losing its creation date, so that historical data is preserved.

#### Critérios de Aceitação

1. THE system SHALL aceitar `PUT /api/tasks/:id` com body contendo campos opcionais para atualização.
2. THE system NÃO SHALL incluir `createdAt` no objeto passado ao `prisma.task.update` em nenhuma circunstância.
3. THE system SHALL definir `updatedByUserId` como `req.session.user.id`.
4. WHEN a tarefa não existir, THE system SHALL retornar HTTP 404.
5. WHEN a atualização for bem-sucedida, THE system SHALL retornar HTTP 200 com a tarefa atualizada.

---

### Requisito 8 — Exclusão de Tarefa (Backend)

**User Story:** As a user, I want to delete a task so that completed or invalid tasks can be removed.

#### Critérios de Aceitação

1. THE system SHALL aceitar `DELETE /api/tasks/:id` e deletar a tarefa do banco.
2. THE system SHALL deixar o Prisma cascade deletar os comentários da tarefa.
3. WHEN a exclusão for bem-sucedida, THE system SHALL retornar HTTP 204.
4. WHEN a tarefa não existir, THE system SHALL retornar HTTP 404.

---

### Requisito 9 — Board Kanban (Frontend)

**User Story:** As a user, I want to see the tasks of the active sprint in a Kanban board with 5 columns, so that I have a visual overview of the work in progress.

#### Critérios de Aceitação

1. THE KanbanBoard SHALL exibir 5 colunas: `todo`, `doing`, `testing`, `review`, `done`.
2. THE KanbanBoard SHALL filtrar e exibir apenas tarefas de sprints com `status: IN_PROGRESS` do projeto ativo.
3. THE KanbanBoard SHALL usar `useKanban` hook (TanStack Query) para buscar os dados via `GET /api/tasks?projectId=&sprintId=`.
4. WHEN não houver sprint ativa, THE KanbanBoard SHALL exibir uma mensagem informando que nenhuma sprint está em andamento.

---

### Requisito 10 — TaskCard (Frontend)

**User Story:** As a user, I want each task card to show key information so that I can assess the task at a glance.

#### Critérios de Aceitação

1. THE TaskCard SHALL exibir: título, prioridade (badge colorido), responsável, data de vencimento.
2. WHEN a `dueDate` for anterior à data atual e o status não for `done`, THE TaskCard SHALL exibir um indicador visual de atraso.
3. WHEN o usuário clicar no card, THE TaskCard SHALL abrir o `TaskModal` em modo de edição.

---

### Requisito 11 — Drag-and-Drop (Frontend)

**User Story:** As a user, I want to drag tasks between columns to update their status visually, so that I don't need to open a modal to change status.

#### Critérios de Aceitação

1. THE KanbanBoard SHALL usar `@dnd-kit/core` para implementar drag-and-drop.
2. WHEN uma tarefa for solta em uma coluna diferente, THE system SHALL chamar `PUT /api/tasks/:id` com o novo `status` correspondente à coluna.
3. WHEN a chamada à API for bem-sucedida, THE system SHALL chamar `queryClient.invalidateQueries` para o board (substituindo o `window.reloadKanbanDashboard` global do original).
4. WHEN a chamada à API falhar, THE system SHALL reverter o card para a coluna original e exibir uma notificação de erro.

---

### Requisito 12 — TaskModal (Frontend)

**User Story:** As a user, I want a modal to create and edit tasks with all relevant fields, so that I can manage tasks without leaving the Kanban view.

#### Critérios de Aceitação

1. THE TaskModal SHALL ter campos: título, descrição, prioridade (select), responsável (select de membros), dueDate (date picker), sprint (select).
2. WHEN em modo de criação, THE TaskModal SHALL submeter `POST /api/tasks` e fechar após sucesso.
3. WHEN em modo de edição, THE TaskModal SHALL pré-popular os campos e submeter `PUT /api/tasks/:id`.
4. WHEN o formulário for submetido com sucesso, THE TaskModal SHALL chamar `invalidateQueries` para o board.

---

### Requisito 13 — Delete de Card (Frontend)

**User Story:** As a user, I want to delete a task card from the Kanban board, so that resolved or invalid tasks are removed.

#### Critérios de Aceitação

1. THE TaskCard SHALL ter um botão de delete acessível (ex: ícone no hover).
2. WHEN o botão de delete for clicado, THE system SHALL exibir um modal de confirmação.
3. WHEN o usuário confirmar, THE system SHALL chamar `DELETE /api/tasks/:id` — corrigindo o bug original que não chamava a API.
4. WHEN a chamada for bem-sucedida, THE system SHALL chamar `invalidateQueries` para remover o card do board.
