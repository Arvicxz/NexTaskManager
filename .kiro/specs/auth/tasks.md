# Plano de Implementação: Auth

## Visão Geral

Implementação completa do sistema de autenticação: backend com bcrypt + sessão Redis, e frontend com Zustand + TanStack Query + ProtectedRoute. Corrige os problemas originais de senha em texto puro e ausência de sessão real.

## Tarefas

- [ ] 1. Configurar tipos de sessão e módulo de auth backend
  - [ ] 1.1 Criar `apps/api/src/types/session.d.ts` com declaração de módulo para `@fastify/session` incluindo `user?: { id, name, email, role }`
    - _Requisitos: 2.3_

  - [ ] 1.2 Criar `apps/api/src/modules/auth/auth.schema.ts` com `RegisterBodySchema` e `LoginBodySchema` usando Zod
    - `RegisterBodySchema`: name (min 1), email (email), password (min 8)
    - `LoginBodySchema`: email (email), password (min 1)
    - _Requisitos: 1.1, 2.1_

  - [ ] 1.3 Criar `apps/api/src/modules/auth/auth.service.ts` com funções `registerUser`, `loginUser`, `getUserById`
    - `registerUser`: verifica unicidade do email (HTTP 409), bcrypt hash 12 rounds, cria user com role MEMBER
    - `loginUser`: busca por email, bcrypt.compare, retorna user sem password ou null
    - `getUserById`: retorna user sem password
    - _Requisitos: 1.2, 1.3, 1.4, 2.2, 2.5_

- [ ] 2. Implementar controllers e rotas de auth
  - [ ] 2.1 Criar `apps/api/src/modules/auth/auth.controller.ts` com handlers `register`, `login`, `logout`, `me`
    - `register`: valida body, chama service, retorna 201 `{ id, name, email, role }`
    - `login`: valida body, popula `req.session.user`, retorna 200 `{ id, name, email, role }`
    - `logout`: chama `req.session.destroy()`, retorna 200
    - `me`: retorna `req.session.user` ou 401
    - _Requisitos: 1.5, 2.3, 2.4, 3.2, 3.3, 4.2, 4.3_

  - [ ] 2.2 Criar `apps/api/src/modules/auth/auth.routes.ts` registrando os 4 endpoints em `/api/auth`
    - POST /api/auth/register → register
    - POST /api/auth/login → login
    - POST /api/auth/logout → logout
    - GET /api/auth/me → me
    - _Requisitos: 1.1, 2.1, 3.1, 4.1_

  - [ ] 2.3 Criar `apps/api/src/hooks/authenticate.ts` com hook `onRequest` que protege rotas exceto `/api/auth/*`
    - Verificar se path começa com `/api/auth` — se sim, prosseguir
    - Se não, verificar `req.session.user` — se ausente, retornar 401 `{ message: 'Não autenticado' }`
    - _Requisitos: 5.1, 5.2, 5.3, 5.4_

- [ ] 3. Registrar auth no servidor
  - [ ] 3.1 Registrar `authRoutes` no `apps/api/src/server.ts` ou `app.ts` com prefix `/api/auth`
    - Registrar hook `authenticate` via `fastify.addHook('onRequest', authenticate)` antes das rotas
    - _Requisitos: 5.1_

- [ ] 4. Checkpoint backend — Verificar endpoints de auth
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

- [ ] 5. Implementar authStore e hook useAuth (Frontend)
  - [ ] 5.1 Criar `apps/web/src/store/authStore.ts` com Zustand store `{ user, setUser, clearUser }`
    - Tipo `User` importado de `@taskflow/types`
    - SEM persistência em localStorage
    - _Requisitos: 8.1, 8.2, 8.3, 8.4_

  - [ ] 5.2 Criar `apps/web/src/hooks/useAuth.ts` com TanStack Query buscando `GET /api/auth/me`
    - `queryKey: ['auth', 'me']`, `staleTime: Infinity`, `retry: false`
    - Ao receber dados: chamar `setUser(data)`
    - Ao receber erro 401: chamar `clearUser()`
    - Retornar `{ user, isLoading }`
    - _Requisitos: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ] 5.3 Criar `apps/web/src/ProtectedRoute.tsx` que usa `useAuth` para proteger rotas
    - Loading → `<LoadingSpinner />`
    - user null → `<Navigate to="/login" replace />`
    - user presente → renderiza children
    - _Requisitos: 10.1, 10.2, 10.3, 10.4_

- [ ] 6. Implementar páginas de Login e Registro
  - [ ] 6.1 Criar `apps/web/src/features/auth/LoginPage.tsx` com formulário de login
    - Campos: email, senha
    - Validação Zod client-side com `LoginBodySchema` de `@taskflow/types` ou schema local
    - POST /api/auth/login via axios
    - Sucesso: `setUser(data)` + `navigate('/')`
    - Erro: exibir mensagem do servidor
    - Link para /register
    - _Requisitos: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ] 6.2 Criar `apps/web/src/features/auth/RegisterPage.tsx` com formulário de registro
    - Campos: nome, email, senha
    - Validação Zod client-side
    - POST /api/auth/register via axios
    - Sucesso: `navigate('/login')` com mensagem de sucesso
    - Erro: exibir mensagem do servidor (ex: email duplicado)
    - Link para /login
    - _Requisitos: 7.1, 7.2, 7.3, 7.4_

- [ ] 7. Configurar rotas e logout
  - [ ] 7.1 Atualizar `apps/web/src/router/index.tsx` com rotas `/login`, `/register` e rotas protegidas via `ProtectedRoute`
    - _Requisitos: 10.1_

  - [ ] 7.2 Implementar botão/ação de logout no componente de layout principal (Sidebar ou Header)
    - POST /api/auth/logout → `clearUser()` → `queryClient.clear()` → `navigate('/login')`
    - _Requisitos: 11.1, 11.2, 11.3, 11.4_

- [ ] 8. Checkpoint final — Verificar fluxo completo de auth
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- O bcrypt com 12 rounds é intencional para segurança — não reduzir
- `withCredentials: true` no axios é obrigatório para enviar o cookie HttpOnly

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["2.1", "2.3", "5.1"] },
    { "id": 3, "tasks": ["2.2", "5.2"] },
    { "id": 4, "tasks": ["3.1", "5.3"] },
    { "id": 5, "tasks": ["6.1", "6.2"] },
    { "id": 6, "tasks": ["7.1", "7.2"] }
  ]
}
```
