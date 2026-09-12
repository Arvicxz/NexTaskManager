# Design Document — Auth

## Visão Geral

O sistema de autenticação usa sessões armazenadas no Redis via `@fastify/session`. O backend expõe 4 endpoints em `/api/auth/*` e um hook `authenticate` que protege todas as demais rotas. O frontend usa TanStack Query para hidratar o estado de autenticação a partir do servidor, com Zustand como store local.

---

## Arquitetura Backend

### Estrutura de Módulo

```
apps/api/src/
  modules/auth/
    auth.schema.ts      ← schemas Zod para validação de input
    auth.service.ts     ← lógica de negócio (hash, compare, queries Prisma)
    auth.controller.ts  ← handlers Fastify
    auth.routes.ts      ← registro de rotas
  hooks/
    authenticate.ts     ← onRequest hook global
```

### Convenção de Módulo

Todos os módulos backend seguem a ordem: `schema.ts → service.ts → controller.ts → routes.ts`.

### Schemas de Input (`auth.schema.ts`)

```typescript
import { z } from 'zod'

export const RegisterBodySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
})

export const LoginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export type RegisterBody = z.infer<typeof RegisterBodySchema>
export type LoginBody = z.infer<typeof LoginBodySchema>
```

### Serviço (`auth.service.ts`)

```typescript
// Funções principais:
// registerUser(data): verifica email único, hash bcrypt 12 rounds, cria User com role MEMBER
// loginUser(data): busca user por email, bcrypt.compare, retorna user ou null
// getUserById(id): busca user por id, retorna sem password
```

### Controller (`auth.controller.ts`)

```typescript
// register: valida body, chama service, retorna 201 { id, name, email, role }
// login: valida body, chama service, popula req.session.user, retorna 200 { id, name, email, role }
// logout: chama req.session.destroy(), retorna 200
// me: retorna req.session.user ou 401
```

### Hook authenticate (`hooks/authenticate.ts`)

```typescript
import { FastifyRequest, FastifyReply } from 'fastify'

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  if (req.routeOptions.url?.startsWith('/api/auth')) return
  if (!req.session.user) {
    return reply.status(401).send({ message: 'Não autenticado' })
  }
}
```

O hook é registrado em `server.ts` como `fastify.addHook('onRequest', authenticate)` antes das rotas.

### Tipagem da Sessão

```typescript
// apps/api/src/types/session.d.ts
import '@fastify/session'

declare module '@fastify/session' {
  interface FastifySessionObject {
    user?: {
      id: string
      name: string
      email: string
      role: 'ADMIN' | 'MANAGER' | 'MEMBER'
    }
  }
}
```

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/auth/
    LoginPage.tsx
    RegisterPage.tsx
  store/
    authStore.ts
  hooks/
    useAuth.ts
  router/
    index.tsx        ← define rotas /login, /register e rotas protegidas
  ProtectedRoute.tsx
```

### authStore (Zustand)

```typescript
// apps/web/src/store/authStore.ts
import { create } from 'zustand'
import type { User } from '@taskflow/types'

interface AuthState {
  user: User | null
  setUser: (user: User) => void
  clearUser: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  clearUser: () => set({ user: null }),
}))
```

**Decisão**: sem `persist` middleware — a sessão é mantida no servidor Redis. Ao recarregar, o `useAuth` busca `/api/auth/me` para reidratar.

### Hook `useAuth`

```typescript
// apps/web/src/hooks/useAuth.ts
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useAuthStore } from '../store/authStore'

export function useAuth() {
  const setUser = useAuthStore((s) => s.setUser)
  const clearUser = useAuthStore((s) => s.clearUser)
  const user = useAuthStore((s) => s.user)

  const query = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await api.get('/api/auth/me')
      return res.data
    },
    staleTime: Infinity,
    retry: false,
  })

  // efeito: sincronizar resultado com store
  // se query.data → setUser; se query.error (401) → clearUser

  return { user: query.data ?? user, isLoading: query.isLoading }
}
```

### ProtectedRoute

```typescript
// apps/web/src/ProtectedRoute.tsx
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <LoadingSpinner />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}
```

### Fluxo de Login

```
LoginPage
  → valida com LoginBodySchema (Zod client-side)
  → POST /api/auth/login
  → sucesso: setUser(data) + navigate('/')
  → erro: exibe mensagem do servidor
```

### Fluxo de Logout

```
LogoutButton (no Layout)
  → POST /api/auth/logout
  → clearUser()
  → queryClient.clear()   ← limpa todo o cache TanStack Query
  → navigate('/login')
```

### Configuração do axios (`lib/api.ts`)

```typescript
import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,  // envia cookie HttpOnly nas requisições
})

// Interceptor: redireciona para /login em 401
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
```

---

## Fluxo de Dados

```
Carregamento inicial
  → ProtectedRoute renderiza
  → useAuth dispara GET /api/auth/me
  → Servidor: verifica req.session.user no Redis
    → 200: setUser() → renderiza página protegida
    → 401: clearUser() → navigate('/login')
```

---

## Propriedades de Corretude

**Propriedade 1 — Senhas nunca em texto puro**
Para todo usuário criado, o campo `password` no banco deve ser um hash bcrypt (começa com `$2b$`), nunca a senha original.

**Propriedade 2 — Role sempre MEMBER no registro**
Independentemente do payload enviado pelo cliente, `role` deve ser `MEMBER` após o registro.

**Propriedade 3 — Sessão válida após login**
Após um login bem-sucedido, qualquer requisição com o cookie retornado deve passar pelo hook `authenticate`.

**Propriedade 4 — Sessão inválida após logout**
Após logout, o mesmo cookie não deve passar pelo hook `authenticate`.
