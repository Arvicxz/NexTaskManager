# Requirements Document — Auth

## Introdução

Esta spec cobre o sistema completo de autenticação do NexTask Manager. O backend implementa registro, login, logout e verificação de sessão com bcrypt e Redis. O frontend implementa as páginas de login e registro, o store Zustand de usuário autenticado, o hook `useAuth` com TanStack Query, e o `ProtectedRoute` que redireciona usuários não autenticados. Sessões são mantidas via cookie HttpOnly — sem JWT, sem localStorage para dados de auth.

---

## Glossário

- **Session**: objeto `req.session.user` armazenado no Redis via `@fastify/session`, identificado por cookie HttpOnly
- **authStore**: store Zustand em `apps/web/src/store/authStore.ts` com `{ user, setUser, clearUser }`
- **useAuth**: hook TanStack Query que chama `GET /api/auth/me` para hidratar o `authStore`
- **ProtectedRoute**: componente React Router que redireciona para `/login` se `useAuth` retornar 401
- **Hook authenticate**: `onRequest` hook do Fastify em `src/hooks/authenticate.ts` que protege todas as rotas exceto `/api/auth/*`

---

## Requisitos

### Requisito 1 — Registro de Usuário

**User Story:** As a new user, I want to register an account with name, email and password, so that I can access the NexTask Manager application.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/auth/register` com body `{ name, email, password }` validado por schema Zod.
2. WHEN o email já estiver cadastrado, THE system SHALL retornar HTTP 409 com mensagem de erro.
3. THE system SHALL armazenar a senha usando bcrypt com 12 rounds — nunca em texto puro.
4. THE system SHALL definir `role` como `MEMBER` independentemente do que o cliente enviar.
5. WHEN o registro for bem-sucedido, THE system SHALL retornar HTTP 201 com `{ id, name, email, role }` sem expor o hash da senha.

---

### Requisito 2 — Login

**User Story:** As a registered user, I want to log in with my email and password, so that I get a session cookie and access to the application.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/auth/login` com body `{ email, password }` validado por schema Zod.
2. WHEN o email não existir ou a senha for incorreta, THE system SHALL retornar HTTP 401 com mensagem genérica (sem revelar qual campo está errado).
3. WHEN as credenciais forem válidas, THE system SHALL criar `req.session.user = { id, name, email, role }` no Redis.
4. WHEN as credenciais forem válidas, THE system SHALL retornar HTTP 200 com `{ id, name, email, role }` e o cookie de sessão HttpOnly no header `Set-Cookie`.
5. THE system SHALL usar `bcrypt.compare` para verificar a senha.

---

### Requisito 3 — Logout

**User Story:** As an authenticated user, I want to log out, so that my session is destroyed and no one can reuse my cookie.

#### Critérios de Aceitação

1. THE system SHALL aceitar `POST /api/auth/logout` sem body.
2. WHEN chamado com uma sessão ativa, THE system SHALL chamar `req.session.destroy()` e retornar HTTP 200.
3. WHEN chamado sem sessão ativa, THE system SHALL retornar HTTP 200 (idempotente).
4. AFTER logout, THE system SHALL expirar o cookie de sessão no cliente via header `Set-Cookie` com `Max-Age=0`.

---

### Requisito 4 — Verificação de Sessão (`/me`)

**User Story:** As the frontend, I want to check if the current user is authenticated on page load, so that the app can redirect to login or render the main UI.

#### Critérios de Aceitação

1. THE system SHALL aceitar `GET /api/auth/me` sem body.
2. WHEN a sessão for válida, THE system SHALL retornar HTTP 200 com `{ id, name, email, role }` de `req.session.user`.
3. WHEN não houver sessão ou ela estiver expirada, THE system SHALL retornar HTTP 401.

---

### Requisito 5 — Hook de Autenticação (Backend)

**User Story:** As a backend developer, I want an `authenticate` hook to protect all routes except auth endpoints, so that unauthenticated requests are rejected before reaching route handlers.

#### Critérios de Aceitação

1. THE authenticate hook SHALL ser registrado como `onRequest` hook no Fastify.
2. THE authenticate hook SHALL ignorar qualquer rota cujo path comece com `/api/auth`.
3. WHEN uma rota protegida for acessada sem sessão válida, THE authenticate hook SHALL retornar HTTP 401 com `{ message: "Não autenticado" }`.
4. WHEN uma rota protegida for acessada com sessão válida, THE authenticate hook SHALL deixar o request prosseguir.

---

### Requisito 6 — Página de Login (Frontend)

**User Story:** As an unauthenticated user, I want a login page with email and password fields, so that I can authenticate and access the application.

#### Critérios de Aceitação

1. THE LoginPage SHALL exibir campos de email e senha com validação Zod client-side antes do envio.
2. WHEN a validação falhar, THE LoginPage SHALL exibir mensagens de erro inline em cada campo.
3. WHEN o login for bem-sucedido, THE LoginPage SHALL chamar `authStore.setUser()` com os dados retornados e navegar para `/`.
4. WHEN o servidor retornar erro, THE LoginPage SHALL exibir a mensagem de erro do servidor.
5. THE LoginPage SHALL ter um link para a página de registro.

---

### Requisito 7 — Página de Registro (Frontend)

**User Story:** As a new user, I want a registration page, so that I can create an account without contacting an admin.

#### Critérios de Aceitação

1. THE RegisterPage SHALL exibir campos de nome, email e senha com validação Zod client-side.
2. WHEN o registro for bem-sucedido, THE RegisterPage SHALL navegar para `/login` com mensagem de sucesso.
3. WHEN o servidor retornar erro (ex: email duplicado), THE RegisterPage SHALL exibir a mensagem de erro.
4. THE RegisterPage SHALL ter um link para a página de login.

---

### Requisito 8 — authStore (Zustand)

**User Story:** As the frontend application, I want a Zustand store for the authenticated user, so that any component can access the current user without prop drilling.

#### Critérios de Aceitação

1. THE authStore SHALL exportar um hook `useAuthStore` com estado `{ user: User | null }`.
2. THE authStore SHALL expor a ação `setUser(user: User)` que atualiza o estado.
3. THE authStore SHALL expor a ação `clearUser()` que define `user` como `null`.
4. THE authStore NÃO SHALL persistir dados no localStorage — a fonte de verdade é a sessão do servidor.

---

### Requisito 9 — Hook `useAuth` (TanStack Query)

**User Story:** As the frontend, I want a `useAuth` hook that fetches the current session from the server, so that the app correctly reflects login state after page reload.

#### Critérios de Aceitação

1. THE useAuth hook SHALL chamar `GET /api/auth/me` via TanStack Query com `queryKey: ['auth', 'me']`.
2. WHEN a query retornar dados, THE useAuth hook SHALL chamar `authStore.setUser()` com o usuário retornado.
3. WHEN a query retornar erro 401, THE useAuth hook SHALL chamar `authStore.clearUser()`.
4. THE useAuth hook SHALL usar `staleTime: Infinity` para evitar refetches desnecessários de sessão.
5. THE useAuth hook SHALL retornar `{ user, isLoading }` para uso nos componentes.

---

### Requisito 10 — ProtectedRoute

**User Story:** As the application, I want unauthenticated users redirected to the login page, so that protected routes are never rendered for anonymous visitors.

#### Critérios de Aceitação

1. THE ProtectedRoute SHALL envolver rotas que requerem autenticação no React Router.
2. WHILE a query do `useAuth` estiver carregando, THE ProtectedRoute SHALL exibir um indicador de loading.
3. WHEN `user` for `null` após o carregamento, THE ProtectedRoute SHALL redirecionar para `/login`.
4. WHEN `user` estiver presente, THE ProtectedRoute SHALL renderizar o componente filho normalmente.

---

### Requisito 11 — Logout (Frontend)

**User Story:** As an authenticated user, I want a logout button that clears my session and returns me to the login page.

#### Critérios de Aceitação

1. THE logout action SHALL chamar `POST /api/auth/logout` via axios.
2. AFTER o logout ser confirmado pelo servidor, THE logout action SHALL chamar `authStore.clearUser()`.
3. AFTER o logout, THE logout action SHALL navegar para `/login` via React Router.
4. THE logout action SHALL ser acionado por um botão acessível no layout principal (sidebar ou header).
