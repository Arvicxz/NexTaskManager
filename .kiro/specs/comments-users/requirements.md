# Requirements Document — Comments e Users

## Introdução

Esta spec cobre dois módulos relacionados: (1) o sistema de comentários em tarefas, que corrige o bug do projeto original onde comentários eram salvos apenas no localStorage; e (2) a gestão de usuários, acessível apenas para administradores. Ambos os módulos têm backend e frontend integrados.

---

## Glossário

- **CommentSection**: componente dentro do `TaskModal` que exibe e cria comentários
- **useComments**: hook TanStack Query para listar comentários de uma tarefa
- **UsersPage**: página de administração de usuários, acessível apenas para ADMIN
- **localStorage bug**: bug do projeto original onde comentários eram persistidos no localStorage em vez do banco de dados

---

## Requisitos

### Requisito 1 — Listagem de Comentários (Backend)

**User Story:** As a user, I want to see all comments for a task in chronological order, so that I can follow the discussion.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/tasks/:id/comments` e retornar os comentários da tarefa em ordem cronológica crescente (`createdAt ASC`).
2. THE system SHALL incluir em cada comentário: `id`, `text`, `createdAt`, `userId`, e o nome do autor via join ou include do Prisma.
3. WHEN a tarefa não existir, THE system SHALL retornar HTTP 404.
4. THE system SHALL requerer autenticação.

---

### Requisito 2 — Criação de Comentário (Backend)

**User Story:** As a user, I want to add a comment to a task so that I can communicate with the team about it.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/tasks/:id/comments` com body `{ text: string }` validado por schema Zod.
2. THE system SHALL definir `userId` como `req.session.user.id` — o cliente não pode definir o autor.
3. WHEN a tarefa não existir, THE system SHALL retornar HTTP 404.
4. WHEN o comentário for criado, THE system SHALL retornar HTTP 201 com os dados do comentário criado incluindo o nome do autor.
5. THE system NÃO SHALL aceitar nem persistir comentários no localStorage — todos devem ir ao banco de dados.

---

### Requisito 3 — Componente CommentSection (Frontend)

**User Story:** As a user, I want to see and post comments inside the task modal, so that discussions stay linked to the task.

#### Critérios de Aceitação

1. THE CommentSection SHALL ser exibido dentro do `TaskModal` quando uma tarefa existente for aberta.
2. THE CommentSection SHALL listar comentários existentes usando `useComments` hook.
3. Cada comentário SHALL exibir: nome do autor, texto e data formatada.
4. THE CommentSection SHALL ter um campo de texto e botão "Comentar" para criar novos comentários.
5. WHEN um comentário for criado com sucesso, THE CommentSection SHALL limpar o campo e recarregar a lista via `invalidateQueries(['comments', taskId])`.

---

### Requisito 4 — Hook `useComments` (Frontend)

**User Story:** As the frontend, I want a TanStack Query hook for comments so that the list is cached and automatically refreshed after mutations.

#### Critérios de Aceitação

1. THE useComments hook SHALL aceitar `taskId` como parâmetro.
2. THE useComments hook SHALL chamar `GET /api/tasks/:id/comments` com `queryKey: ['comments', taskId]`.
3. THE useComments hook SHALL retornar `{ comments, isLoading, error }`.
4. WHEN `taskId` for `null` ou `undefined`, THE useComments hook SHALL não fazer a requisição (usar `enabled: !!taskId`).

---

### Requisito 5 — Listagem de Usuários (Backend)

**User Story:** As an ADMIN, I want to list all users with their details, so that I can manage the system's user base.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/users` e retornar todos os usuários com campos `{ id, name, email, role, createdAt }`.
2. THE system SHALL requerer que o usuário autenticado tenha role `ADMIN` — caso contrário retornar HTTP 403.
3. THE system NÃO SHALL retornar o campo `password`.

---

### Requisito 6 — Exclusão de Usuário (Backend)

**User Story:** As an ADMIN, I want to delete a user account, so that I can remove users who no longer need access.

#### Critérios de Aceitação

1. THE system SHALL aceitar `DELETE /api/users/:id`.
2. THE system SHALL requerer role `ADMIN` — caso contrário retornar HTTP 403.
3. THE system NÃO SHALL permitir que um ADMIN delete sua própria conta (retornar HTTP 400).
4. WHEN a exclusão for bem-sucedida, THE system SHALL retornar HTTP 204.

---

### Requisito 7 — Página de Usuários (Frontend)

**User Story:** As an ADMIN, I want a users management page so that I can view and manage all user accounts.

#### Critérios de Aceitação

1. THE UsersPage SHALL exibir uma tabela com colunas: id, nome, email, badge de role, data de criação.
2. THE UsersPage SHALL ser acessível apenas quando `user.role === 'ADMIN'`.
3. THE frontend SHALL esconder o item de navegação "Usuários" para não-admins.
4. WHEN um não-admin acessar a rota `/users` diretamente, THE ProtectedRoute ou a rota SHALL redirecionar para `/`.

---

### Requisito 8 — Delete de Usuário (Frontend)

**User Story:** As an ADMIN, I want to delete a user with a confirmation step, so that I don't accidentally remove an account.

#### Critérios de Aceitação

1. THE UsersPage SHALL ter um botão de delete em cada linha da tabela.
2. WHEN o botão for clicado, THE system SHALL abrir um modal de confirmação com o nome do usuário.
3. WHEN o usuário confirmar, THE system SHALL chamar `DELETE /api/users/:id`.
4. WHEN a exclusão for bem-sucedida, THE UsersPage SHALL recarregar a lista via `invalidateQueries(['users'])`.
