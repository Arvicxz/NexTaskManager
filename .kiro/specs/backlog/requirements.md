# Requirements Document — Backlog

## Introdução

Esta spec cobre a página de Backlog do NexTask Manager, onde o usuário gerencia sprints e as tarefas associadas a cada sprint. O backlog é a visão de planejamento: o usuário cria e organiza sprints, move tarefas entre sprints, e inicia uma sprint quando o planejamento estiver completo. Ao iniciar uma sprint, o board Kanban é automaticamente atualizado via TanStack Query `invalidateQueries`.

---

## Glossário

- **BacklogPage**: página principal do módulo backlog
- **SprintCard**: componente que exibe uma sprint com suas tarefas em lista
- **TaskRow**: componente de linha de tarefa dentro de um SprintCard
- **Sprint Ativa**: sprint com `status: IN_PROGRESS` — só pode haver uma por projeto
- **Iniciar Sprint**: transição de `PLANNED` → `IN_PROGRESS` via `PUT /api/sprints/:id`

---

## Requisitos

### Requisito 1 — Listagem de Sprints e Tarefas no Backlog

**User Story:** As a user, I want to see all sprints for the active project with their tasks, so that I can plan and organize work before starting a sprint.

#### Critérios de Aceitação

1. THE BacklogPage SHALL exibir todas as sprints do projeto ativo usando dados de `GET /api/sprints?projectId=`.
2. THE BacklogPage SHALL exibir as tarefas de cada sprint usando dados de `GET /api/tasks?projectId=&sprintId=`.
3. THE BacklogPage SHALL exibir também uma seção "Backlog" com tarefas sem sprint (`sprintId: null`).
4. WHEN o projeto ativo mudar, THE BacklogPage SHALL recarregar os dados automaticamente.

---

### Requisito 2 — Criação de Sprint

**User Story:** As a MANAGER or ADMIN, I want to create a sprint with a name and optional dates, so that I can plan iterations for the team.

#### Critérios de Aceitação

1. THE BacklogPage SHALL ter um botão "Nova Sprint" que abre um formulário/modal.
2. THE form SHALL ter campos: nome (obrigatório), startDate (opcional), endDate (opcional).
3. WHEN o formulário for submetido, THE system SHALL chamar `POST /api/sprints` com `status: PLANNED`.
4. WHEN a criação for bem-sucedida, THE BacklogPage SHALL recarregar a lista de sprints via `invalidateQueries`.
5. THE form SHALL ser visível apenas para usuários com role `ADMIN` ou `MANAGER`.

---

### Requisito 3 — Edição de Sprint

**User Story:** As a MANAGER or ADMIN, I want to edit a sprint's name and dates, so that I can adjust the schedule as the project evolves.

#### Critérios de Aceitação

1. THE SprintCard SHALL ter um botão de edição que abre o formulário/modal pré-populado.
2. WHEN o formulário for submetido, THE system SHALL chamar `PUT /api/sprints/:id` com os dados atualizados.
3. WHEN a edição for bem-sucedida, THE BacklogPage SHALL recarregar a lista via `invalidateQueries`.

---

### Requisito 4 — Exclusão de Sprint

**User Story:** As a MANAGER or ADMIN, I want to delete a sprint, so that I can remove planned sprints that are no longer needed.

#### Critérios de Aceitação

1. THE SprintCard SHALL ter um botão de exclusão.
2. WHEN a sprint tiver tarefas associadas, THE system SHALL exibir um modal de confirmação alertando que as tarefas serão desassociadas.
3. WHEN o usuário confirmar, THE system SHALL chamar `DELETE /api/sprints/:id`.
4. WHEN a exclusão for bem-sucedida, THE BacklogPage SHALL recarregar a lista via `invalidateQueries`.

---

### Requisito 5 — Iniciar Sprint

**User Story:** As a MANAGER or ADMIN, I want to start a sprint so that the team can begin working and the Kanban board shows the sprint's tasks.

#### Critérios de Aceitação

1. THE SprintCard SHALL exibir um botão "Iniciar Sprint" apenas quando `status === 'PLANNED'`.
2. WHEN o botão for clicado, THE system SHALL chamar `PUT /api/sprints/:id` com `{ status: 'IN_PROGRESS' }`.
3. WHEN já existir uma sprint `IN_PROGRESS` no projeto, THE system SHALL retornar HTTP 409 e o frontend SHALL exibir a mensagem de erro.
4. WHEN a sprint for iniciada com sucesso, THE system SHALL chamar `queryClient.invalidateQueries(['project', projectId])` para atualizar o Kanban automaticamente.
5. THE SprintCard SHALL exibir um badge de status (PLANNED/IN_PROGRESS/DONE) com cores distintas.

---

### Requisito 6 — Criação de Tarefa no Backlog

**User Story:** As a user, I want to create tasks directly in the backlog, so that I can add work items without going to the Kanban view.

#### Critérios de Aceitação

1. THE BacklogPage SHALL ter um botão "Nova Tarefa" em cada SprintCard e na seção Backlog.
2. WHEN o botão for clicado, THE system SHALL abrir um modal de criação de tarefa.
3. THE form SHALL ter campos: título (obrigatório), descrição, prioridade, responsável, dueDate.
4. WHEN o formulário for submetido, THE system SHALL chamar `POST /api/tasks` com `status: 'backlog'` e o `sprintId` correspondente (ou `null` para a seção Backlog).
5. WHEN a criação for bem-sucedida, THE BacklogPage SHALL recarregar as tarefas via `invalidateQueries`.

---

### Requisito 7 — Edição de Tarefa no Backlog

**User Story:** As a user, I want to edit a task from the backlog view, so that I can update task details during sprint planning.

#### Critérios de Aceitação

1. THE TaskRow SHALL ter um botão de edição que abre o modal de tarefa pré-populado.
2. WHEN o formulário for submetido, THE system SHALL chamar `PUT /api/tasks/:id`.
3. WHEN a edição for bem-sucedida, THE BacklogPage SHALL recarregar as tarefas via `invalidateQueries`.

---

### Requisito 8 — Exclusão de Tarefa no Backlog

**User Story:** As a user, I want to delete a task from the backlog, so that invalid or duplicate work items are removed.

#### Critérios de Aceitação

1. THE TaskRow SHALL ter um botão de exclusão que exibe um modal de confirmação.
2. WHEN o usuário confirmar, THE system SHALL chamar `DELETE /api/tasks/:id`.
3. WHEN a exclusão for bem-sucedida, THE BacklogPage SHALL recarregar as tarefas via `invalidateQueries`.

---

### Requisito 9 — TaskRow (Frontend)

**User Story:** As a user, I want each task row to show essential information so that I can quickly identify tasks during planning.

#### Critérios de Aceitação

1. THE TaskRow SHALL exibir: título, badge de prioridade (low/medium/high), nome do responsável, data de vencimento.
2. WHEN a `dueDate` for anterior à data atual e o status não for `done`, THE TaskRow SHALL exibir indicador visual de atraso.
3. THE TaskRow SHALL ter botões de ação (editar, deletar) visíveis em hover.

---

### Requisito 10 — SprintCard (Frontend)

**User Story:** As a user, I want each sprint card to show the sprint details and task count, so that I can understand the sprint's scope at a glance.

#### Critérios de Aceitação

1. THE SprintCard SHALL exibir: nome da sprint, período (startDate – endDate), badge de status, contagem de tarefas.
2. THE SprintCard SHALL ser expansível/colapsável para mostrar ou ocultar a lista de tarefas.
3. THE SprintCard SHALL exibir botões de ação (editar, deletar, iniciar) com RBAC aplicado.
