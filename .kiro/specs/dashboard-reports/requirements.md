# Requirements Document — Dashboard e Relatórios

## Introdução

Esta spec cobre a página de Dashboard e a página de Relatórios do NexTask Manager. O Dashboard apresenta métricas agregadas do projeto ativo (progresso, workload, alertas) consumindo os dados já calculados no Fat GET de projetos. Os Relatórios permitem filtrar e exportar tarefas como PDF ou CSV. O TanStack Query cuida de todo o cache — sem `MemoryCache` manual.

---

## Glossário

- **DashboardPage**: página com métricas visuais do projeto ativo
- **ReportsPage**: página com tabela filtrável e exportável de tarefas
- **Fat GET**: `GET /api/projects/:id` que retorna projeto + dados agregados (já definido na spec projects)
- **MemoryCache**: cache manual do projeto original — deve ser eliminado em favor do TanStack Query
- **refetchOnWindowFocus**: comportamento do TanStack Query de re-buscar dados ao usuário retornar à aba

---

## Requisitos

### Requisito 1 — Dashboard: Dados Agregados

**User Story:** As a user, I want the dashboard to show aggregated metrics for the active project without manual refresh, so that I always see up-to-date data.

#### Critérios de Aceitação

1. THE DashboardPage SHALL alimentar todos os seus componentes com dados de `GET /api/projects/:id` via TanStack Query.
2. THE DashboardPage SHALL usar `refetchOnWindowFocus: true` para atualizar dados quando o usuário retornar à aba do browser.
3. THE DashboardPage NÃO SHALL usar nenhum mecanismo de cache manual (sem `MemoryCache`, sem variáveis globais de cache).
4. WHEN o projeto ativo mudar, THE DashboardPage SHALL re-buscar os dados automaticamente.
5. WHEN os dados estiverem carregando, THE DashboardPage SHALL exibir skeletons nos componentes.

---

### Requisito 2 — Barra de Progresso

**User Story:** As a user, I want to see the overall progress of the project as a percentage of done tasks, so that I can assess project completion at a glance.

#### Critérios de Aceitação

1. THE ProgressBar SHALL calcular o percentual como `(tasksDone / totalTasks) * 100`.
2. THE ProgressBar SHALL exibir o percentual numericamente ao lado da barra.
3. WHEN `totalTasks` for zero, THE ProgressBar SHALL exibir 0% sem erro de divisão.

---

### Requisito 3 — Cards de Métricas

**User Story:** As a user, I want metric cards showing task counts by status so that I can see work distribution across states.

#### Critérios de Aceitação

1. THE MetricCards SHALL exibir contagem de tarefas para cada status: `backlog`, `todo`, `doing`, `testing`, `review`, `done`.
2. THE MetricCards SHALL usar os dados de `taskCountsByStatus` retornados pelo Fat GET.
3. Cada card SHALL ter um ícone ou cor identificador do status.

---

### Requisito 4 — Lista de Workload

**User Story:** As a manager, I want to see how many tasks are assigned to each team member so that I can identify overloaded or underutilized members.

#### Critérios de Aceitação

1. THE WorkloadList SHALL exibir uma lista de membros com o número de tarefas assignadas a cada um.
2. THE WorkloadList SHALL usar os dados de `workloadByResponsible` retornados pelo Fat GET.
3. THE WorkloadList SHALL ordenar membros por número de tarefas (decrescente).

---

### Requisito 5 — Lista de Alertas

**User Story:** As a user, I want to see alerts for overdue and high-priority tasks so that I can focus on critical items.

#### Critérios de Aceitação

1. THE AlertList SHALL exibir tarefas com `dueDate < now()` e `status != 'done'` como atrasadas.
2. THE AlertList SHALL exibir tarefas com `priority: 'high'` e `status != 'done'` como prioritárias.
3. THE AlertList SHALL usar os dados de `overdueCount` e a lista de tarefas do projeto retornados pelo Fat GET.
4. WHEN não houver alertas, THE AlertList SHALL exibir uma mensagem positiva.

---

### Requisito 6 — Tabela de Tarefas (Relatórios)

**User Story:** As a user, I want a table of all project tasks with filtering capabilities so that I can analyze specific subsets of work.

#### Critérios de Aceitação

1. THE ReportsPage SHALL exibir uma tabela com colunas: título, status, prioridade, responsável, dueDate, createdAt.
2. THE ReportsPage SHALL buscar tarefas via `GET /api/tasks?projectId=` usando TanStack Query.
3. THE ReportsPage SHALL permitir filtro por status (multi-select com checkboxes).
4. THE ReportsPage SHALL permitir filtro por responsável (multi-select com checkboxes).
5. WHEN filtros forem aplicados, THE table SHALL atualizar instantaneamente (filtro client-side, sem nova requisição).

---

### Requisito 7 — Exportar PDF

**User Story:** As a user, I want to export the filtered task table as a PDF, so that I can share reports with stakeholders who don't have access to the system.

#### Critérios de Aceitação

1. THE ReportsPage SHALL ter um botão "Exportar PDF".
2. WHEN o botão for clicado, THE system SHALL abrir a janela de impressão do browser (`window.print()`).
3. THE print view SHALL incluir apenas a tabela de tarefas com CSS inline para formatação adequada.
4. THE print view SHALL ocultar sidebar, botões de ação e filtros via `@media print` CSS.

---

### Requisito 8 — Exportar CSV

**User Story:** As a user, I want to export the filtered task table as a CSV file, so that I can process the data in spreadsheet tools.

#### Critérios de Aceitação

1. THE ReportsPage SHALL ter um botão "Exportar CSV".
2. WHEN o botão for clicado, THE system SHALL gerar um arquivo CSV com encoding UTF-8 com BOM (para compatibilidade com Excel).
3. THE CSV SHALL conter as colunas: título, status, prioridade, responsável, dueDate, createdAt.
4. THE CSV SHALL refletir os filtros ativos (exportar apenas as tarefas visíveis na tabela).
5. THE filename do CSV SHALL incluir o nome do projeto e a data atual no formato `nextask-{projectName}-{YYYY-MM-DD}.csv`.
