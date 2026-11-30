# Estrutura do Projeto

## Visão Geral do Monorepo

```
NexTask-Manager/
├── backend/                        # Backend — Fastify
├── frontend/                       # Frontend — React + Vite
├── packages/
│   └── types/                      # Schemas Zod e tipos compartilhados
├── scripts/
│   └── start-redis.mjs             # Sobe o Redis local (usado por `pnpm dev`)
├── docs/                           # Documentação do sistema e do banco de dados
├── .kiro/
│   ├── steering/                   # Arquivos de contexto permanente do agente
│   └── specs/                      # Specs de features
├── pnpm-workspace.yaml
└── package.json
```

---

## Frontend — `frontend`

```
frontend/
├── src/
│   ├── components/                 # Componentes reutilizáveis (sem lógica de negócio)
│   │   ├── ui/                     # Primitivos: Avatar, Card, Icon, Modal, Toaster, styles.ts
│   │   ├── layout/                 # Sidebar, Topbar
│   │   ├── Layout.tsx              # Shell da área autenticada
│   │   ├── EmptyState.tsx
│   │   └── LoadingSpinner.tsx
│   ├── features/                   # Telas e componentes por domínio
│   │   ├── auth/                   # LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage, AuthLayout, AuthField
│   │   ├── projects/               # ProjectModal, ProjectDeleteButton
│   │   ├── kanban/                 # KanbanPage, KanbanBoard, KanbanColumn, TaskCard, TaskModal
│   │   ├── backlog/                # BacklogPage, SprintCard, SprintFormModal, SprintDeleteModal, TaskRow
│   │   ├── comments/               # CommentSection
│   │   ├── dashboard/              # DashboardPage, StatCard, StatusDistribution, WorkloadPanel, SprintPacePanel, AttentionPanel
│   │   ├── reports/                # ReportsPage
│   │   └── users/                  # UsersPage
│   ├── hooks/                      # Hooks de dados (TanStack Query): useAuth, useProjects, useProject,
│   │                               # useSprints, useBacklog, useKanban, useComments, useReportTasks,
│   │                               # useUsers, useUserSearch
│   ├── lib/
│   │   ├── api.ts                  # Instância do axios com baseURL e interceptors
│   │   ├── sprint.ts               # Utilitários de sprint
│   │   └── taskMeta.ts             # Rótulos/cores de status e prioridade
│   ├── router/
│   │   └── index.tsx               # Definição das rotas (React Router)
│   ├── store/                      # Zustand: authStore, projectStore (projeto ativo), toastStore
│   ├── ProtectedRoute.tsx          # Redireciona para /login se sem sessão
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── index.html
└── package.json
```

### Convenções de nomes — Frontend
- Componentes: PascalCase (`TaskCard.tsx`, `ProjectModal.tsx`)
- Hooks: camelCase com prefixo `use`, em `src/hooks/` (`useProjects.ts`, `useAuth.ts`)
- Stores Zustand: camelCase com sufixo `Store` (`authStore.ts`, `projectStore.ts`)
- Constantes: UPPER_SNAKE_CASE no próprio arquivo ou em `lib/`

---

## Backend — `backend`

```
backend/
├── src/
│   ├── config/
│   │   ├── env.ts                  # Validação das variáveis de ambiente com Zod (falha no boot se inválido)
│   │   ├── cors-origins.ts         # Parse de CORS_ORIGIN (lista de origens)
│   │   └── trust-proxy.ts          # Configuração de TRUST_PROXY
│   ├── plugins/                    # prisma.ts, redis.ts, session.ts (store sobre ioredis), cors.ts
│   ├── hooks/
│   │   └── authenticate.ts         # Protege as rotas e revalida a sessão contra o banco
│   ├── authorization/
│   │   └── access.ts               # Regras de acesso por recurso (require*/can*, filtros where)
│   ├── security/
│   │   ├── admin-policy.ts         # Último ADMIN, conta de emergência
│   │   ├── password-policy.ts      # Regras de senha (inclui checagem de vazamento)
│   │   ├── rate-limit.ts           # Rate limit sobre Redis
│   │   └── session-policy.ts       # Rotação, expiração e fingerprint da sessão
│   ├── audit/
│   │   └── audit.ts                # audit() / withAudit() → tabela AuditLog
│   ├── mail/                       # mailer.ts (interface) + resend.mailer.ts
│   ├── common/
│   │   └── pagination.ts           # skip/take, MAX_TAKE = 200
│   ├── modules/
│   │   ├── auth/                   # auth.{schema,service,controller,routes}.ts + password-reset.service.ts
│   │   ├── users/                  # user.{service,controller,routes}.ts
│   │   ├── projects/               # project.{schema,service,controller,routes}.ts
│   │   ├── sprints/                # sprint.{schema,service,controller,routes}.ts
│   │   ├── tasks/                  # task.{schema,service,controller,routes}.ts
│   │   └── comments/               # comment.{schema,service,controller,routes}.ts
│   ├── types/
│   │   └── session.d.ts            # Tipagem da sessão
│   ├── __tests__/                  # Testes unitários e de integração (Vitest + supertest)
│   ├── app.ts                      # Monta o Fastify: plugins, hooks e rotas
│   └── server.ts                   # Entry point
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── .env                            # Variáveis locais (nunca comitar)
├── .env.test.example               # Template para os testes (banco separado)
├── vitest.config.mts
├── tsconfig.json
└── package.json
```

### Convenções de nomes — Backend
- Arquivos de módulo no singular: `<modulo>.schema.ts`, `<modulo>.service.ts`, `<modulo>.controller.ts`, `<modulo>.routes.ts`
- Plugins Fastify: um arquivo por plugin em `src/plugins/`
- Rotas prefixadas com `/api/`; em `/api/auth/` só register, login, forgot-password e reset-password são públicas
- Toda rota que recebe id de projeto/tarefa/sprint/comentário passa por `authorization/access.ts` antes de tocar nos dados
- Nomes de funções de serviço: verbos em inglês (`createProject`, `deleteUser`, `getProjectById`)

---

## Pacote Compartilhado — `packages/types`

```
packages/types/
├── src/
│   ├── schemas/
│   │   ├── user.schema.ts
│   │   ├── project.schema.ts
│   │   ├── projectMember.schema.ts
│   │   ├── sprint.schema.ts
│   │   ├── task.schema.ts
│   │   └── comment.schema.ts
│   └── index.ts                    # Re-exporta tudo
└── package.json                    # name: "@nextask/types"
```

---

## Variáveis de Ambiente

### `backend/.env`
```
DATABASE_URL=           # Connection string do PostgreSQL (Supabase)
REDIS_URL=              # URL do Redis
SESSION_SECRET=         # String aleatória longa (mínimo 32 chars)
CORS_ORIGIN=http://localhost:5173
PORT=3333                       # opcional
NODE_ENV=development            # opcional
SESSION_IDLE_MINUTES=30         # opcional
SESSION_ABSOLUTE_HOURS=12       # opcional
TRUST_PROXY=                    # opcional, atrás de proxy reverso
RESEND_API_KEY=                 # opcional, envio de email de reset
MAIL_FROM=                      # opcional
PASSWORD_BREACH_CHECK=true      # opcional
```

### `backend/.env.test`
Ver `backend/.env.test.example` — usa `TEST_DATABASE_URL` (banco separado, dados apagados a cada teste).

### `frontend/.env`
```
VITE_API_URL=http://localhost:3333
```

---

## Regras Gerais de Estrutura
- Nunca crie arquivos fora das pastas definidas acima sem justificativa
- Nunca importe de `frontend` para `backend` ou vice-versa — use `packages/types` para compartilhar
- Testes do backend ficam em `backend/src/__tests__/` (`*.test.ts` e `*.integration.test.ts`)
- Arquivos `.env` nunca são commitados — apenas os templates `.example`
