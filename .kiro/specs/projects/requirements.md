# Requirements Document — Projects

## Introdução

Esta spec cobre o módulo de projetos do NexTask Manager: CRUD completo de projetos com RBAC, gestão de membros, dados agregados para o dashboard, e a sidebar de navegação do frontend com listagem de projetos. O backend expõe endpoints RESTful protegidos pelo hook `authenticate`. O frontend consome esses endpoints via TanStack Query e mantém o projeto ativo em Zustand.

---

## Glossário

- **Projeto Ativo**: projeto selecionado pelo usuário, armazenado em `useProjectStore.activeProjectId`
- **Fat GET**: `GET /api/projects/:id` que retorna projeto + dados agregados calculados em paralelo
- **RBAC**: controle de acesso por papel — ADMIN, MANAGER, MEMBER
- **Membro**: usuário listado em `ProjectMember` para um projeto específico
- **useProjectStore**: store Zustand com `{ activeProjectId, setActiveProjectId }`
- **useProjects**: hook TanStack Query que busca a lista de projetos do usuário autenticado
- **ProjectModal**: modal de criação e edição de projetos com multi-select de membros

---

## Requisitos

### Requisito 1 — Listagem de Projetos (Backend)

**User Story:** As a user, I want the API to return only the projects I have access to based on my role, so that I see a list relevant to me.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/projects` com parâmetro opcional `userId` na query string.
2. WHEN o usuário autenticado tiver role `ADMIN`, THE system SHALL retornar todos os projetos do banco.
3. WHEN o usuário autenticado tiver role `MANAGER`, THE system SHALL retornar apenas os projetos cujo `ownerId` seja o `id` do usuário autenticado.
4. WHEN o usuário autenticado tiver role `MEMBER`, THE system SHALL retornar apenas os projetos nos quais o usuário figura como `ProjectMember`.
5. THE system SHALL ignorar o parâmetro `userId` da query e usar sempre `req.session.user.id` para determinar o contexto de autorização.

---

### Requisito 2 — Criação de Projeto (Backend)

**User Story:** As an ADMIN or MANAGER, I want to create a new project with members, so that the team can start working on it.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/projects` com body `{ name, description?, memberIds: string[] }` validado por schema Zod.
2. WHEN o usuário autenticado tiver role `MEMBER`, THE system SHALL retornar HTTP 403.
3. WHEN o projeto for criado, THE system SHALL criar registros `ProjectMember` para cada `userId` em `memberIds`, incluindo o próprio criador.
4. WHEN o projeto for criado com sucesso, THE system SHALL retornar HTTP 201 com os dados do projeto criado.

---

### Requisito 3 — Detalhes Agregados do Projeto (Backend)

**User Story:** As the frontend dashboard, I want a single endpoint that returns the project with all aggregated metrics, so that I can render the dashboard without multiple round trips.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/projects/:id` e retornar um objeto agregado.
2. THE system SHALL executar em paralelo via `Promise.all`: busca do projeto, contagem de tarefas por status, contagem de tarefas por coluna, workload por responsável, contagem de tarefas atrasadas, lista de membros e lista de sprints.
3. THE system SHALL calcular `overdueCount` como o número de tarefas com `dueDate < now()` e `status != 'done'`.
4. WHEN o projeto não existir, THE system SHALL retornar HTTP 404.
5. THE system SHALL retornar os campos: `project`, `taskCountsByStatus`, `workloadByResponsible`, `overdueCount`, `members`, `sprints`.

---

### Requisito 4 — Atualização de Projeto (Backend)

**User Story:** As an ADMIN or MANAGER, I want to update a project's name, description and members, so that the project stays up to date.

#### Critérios de Aceitação

1. THE system SHALL aceitar `PUT /api/projects/:id` com body `{ name?, description?, memberIds?: string[] }`.
2. WHEN o usuário autenticado tiver role `MEMBER`, THE system SHALL retornar HTTP 403.
3. WHEN `memberIds` for fornecido, THE system SHALL sincronizar membros fazendo `deleteMany` dos membros atuais seguido de `createMany` com os novos `memberIds`.
4. WHEN a atualização for bem-sucedida, THE system SHALL retornar HTTP 200 com o projeto atualizado.

---

### Requisito 5 — Exclusão de Projeto (Backend)

**User Story:** As an ADMIN or MANAGER, I want to delete a project, so that stale projects don't clutter the workspace.

#### Critérios de Aceitação

1. THE system SHALL aceitar `DELETE /api/projects/:id`.
2. WHEN o usuário autenticado tiver role `MEMBER`, THE system SHALL retornar HTTP 403.
3. THE system SHALL deletar o projeto e deixar o Prisma cascade deletar membros, tarefas, sprints e comentários relacionados.
4. WHEN a exclusão for bem-sucedida, THE system SHALL retornar HTTP 204.

---

### Requisito 6 — Listagem de Usuários (Backend)

**User Story:** As a project creator, I want to list all users so that I can select members for a project.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/users` e retornar todos os usuários com campos `{ id, name, email, role }`.
2. THE system SHALL requerer autenticação (protegido pelo hook `authenticate`).
3. THE system NÃO SHALL retornar o campo `password` em nenhuma circunstância.

---

### Requisito 7 — Sidebar de Projetos (Frontend)

**User Story:** As a user, I want a sidebar that shows my projects and lets me switch between them, so that I can navigate the application efficiently.

#### Critérios de Aceitação

1. THE Sidebar SHALL exibir a lista de projetos retornada por `useProjects`.
2. THE Sidebar SHALL ser colapsável com ícone de toggle.
3. WHEN um projeto for clicado, THE Sidebar SHALL chamar `useProjectStore.setActiveProjectId()` com o id do projeto.
4. WHEN `activeProjectId` mudar, THE Sidebar SHALL destacar visualmente o projeto ativo.
5. THE Sidebar SHALL exibir links de navegação para: Dashboard, Kanban, Backlog, Relatórios.
6. WHEN a lista de projetos estiver carregando, THE Sidebar SHALL exibir um skeleton ou spinner.

---

### Requisito 8 — Hook `useProjects` (Frontend)

**User Story:** As the frontend, I want a TanStack Query hook that fetches the project list, so that the data is cached and automatically refreshed when invalidated.

#### Critérios de Aceitação

1. THE useProjects hook SHALL chamar `GET /api/projects` via TanStack Query com `queryKey: ['projects']`.
2. THE useProjects hook SHALL retornar `{ projects, isLoading, error }`.
3. WHEN um projeto for criado, editado ou deletado, THE system SHALL chamar `queryClient.invalidateQueries(['projects'])` para revalidar a lista.

---

### Requisito 9 — Modal de Projeto (Frontend)

**User Story:** As an ADMIN or MANAGER, I want a modal to create and edit projects, so that I can manage the project details and team members from the UI.

#### Critérios de Aceitação

1. THE ProjectModal SHALL ter campos para nome (obrigatório) e descrição (opcional).
2. THE ProjectModal SHALL exibir um multi-select de membros populado por `GET /api/users`.
3. WHEN em modo de edição, THE ProjectModal SHALL pré-popular os campos com os dados do projeto existente.
4. WHEN o formulário for submetido com sucesso, THE ProjectModal SHALL fechar e chamar `invalidateQueries(['projects'])`.
5. WHEN a validação Zod falhar, THE ProjectModal SHALL exibir erros inline.

---

### Requisito 10 — RBAC no Frontend

**User Story:** As a MEMBER, I want to not see create/edit/delete buttons for projects, so that I don't accidentally trigger actions I'm not allowed to perform.

#### Critérios de Aceitação

1. THE frontend SHALL esconder botões de criar, editar e deletar projetos quando `user.role === 'MEMBER'`.
2. THE frontend SHALL ler o papel do usuário de `useAuthStore`.
3. WHEN um MEMBER tentar acessar uma rota de administração de projetos diretamente, THE system SHALL retornar HTTP 403 do backend.

---

### Requisito 11 — Estado Vazio

**User Story:** As a new user with no projects, I want to see an empty state message, so that I understand I need to create a project first.

#### Critérios de Aceitação

1. WHEN a lista de projetos estiver vazia, THE Sidebar SHALL exibir uma mensagem informando que nenhum projeto foi encontrado.
2. WHEN nenhum projeto estiver selecionado, THE main content area SHALL exibir um estado vazio com instrução para selecionar um projeto.
