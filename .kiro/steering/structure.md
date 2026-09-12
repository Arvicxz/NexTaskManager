# Estrutura do Projeto

## Visão Geral do Monorepo

```
taskflow-rewrite/
├── apps/
│   ├── web/                        # Frontend — React + Vite
│   └── api/                        # Backend — Fastify
├── packages/
│   └── types/                      # Schemas Zod e tipos compartilhados
├── .kiro/
│   ├── steering/                   # Arquivos de contexto permanente do agente
│   └── specs/                      # Specs de features
├── pnpm-workspace.yaml
└── package.json
```

---

## Frontend — `apps/web`

```
apps/web/
├── src/
│   ├── components/                 # Componentes de UI reutilizáveis (sem lógica de negócio)
│   │   ├── ui/                     # Primitivos: Button, Input, Modal, Badge, Avatar, etc.
│   │   └── layout/                 # AppShell, Sidebar, Header, EmptyState
│   ├── features/                   # Módulos de domínio
│   │   ├── auth/
│   │   │   ├── components/         # LoginForm, RegisterForm
│   │   │   ├── hooks/              # useAuth, useLogin, useRegister
│   │   │   └── types.ts
│   │   ├── projects/
│   │   │   ├── components/         # ProjectModal, ProjectCard
│   │   │   ├── hooks/              # useProjects, useProject, useCreateProject, etc.
│   │   │   ├── store/              # useProjectStore (activeProjectId)
│   │   │   └── types.ts
│   │   ├── kanban/
│   │   │   ├── components/         # KanbanBoard, KanbanColumn, TaskCard, TaskModal
│   │   │   ├── hooks/              # useKanban, useTasks
│   │   │   └── types.ts
│   │   ├── backlog/
│   │   │   ├── components/         # BacklogPage, SprintCard, TaskRow
│   │   │   ├── hooks/              # useSprints, useBacklogTasks
│   │   │   └── types.ts
│   │   ├── dashboard/
│   │   │   ├── components/         # MetricCard, WorkloadList, AlertList, ProgressBar
│   │   │   ├── hooks/              # useDashboard
│   │   │   └── types.ts
│   │   ├── reports/
│   │   │   ├── components/         # ReportsTable, FilterBar, ExportButtons
│   │   │   ├── hooks/              # useReports
│   │   │   └── types.ts
│   │   └── users/
│   │       ├── components/         # UsersTable, DeleteUserModal
│   │       ├── hooks/              # useUsers, useDeleteUser
│   │       └── types.ts
│   ├── hooks/                      # Hooks globais reutilizáveis (useDebounce, usePagination, etc.)
│   ├── lib/
│   │   ├── api.ts                  # Instância do axios com baseURL e interceptors
│   │   └── utils.ts                # Funções utilitárias puras
│   ├── router/
│   │   ├── index.tsx               # Definição das rotas com React Router
│   │   ├── ProtectedRoute.tsx      # Redireciona para /login se sem sessão
│   │   └── routes.ts               # Constantes das rotas (evita strings espalhadas)
│   ├── store/
│   │   └── authStore.ts            # Store Zustand com o usuário logado
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

### Convenções de nomes — Frontend
- Componentes: PascalCase (`TaskCard.tsx`, `ProjectModal.tsx`)
- Hooks: camelCase com prefixo `use` (`useProjects.ts`, `useAuth.ts`)
- Stores Zustand: camelCase com sufixo `Store` (`authStore.ts`, `projectStore.ts`)
- Arquivos de tipo: sempre `types.ts` dentro da feature
- Constantes: UPPER_SNAKE_CASE em `lib/utils.ts` ou no próprio arquivo de feature

---

## Backend — `apps/api`

```
apps/api/
├── src/
│   ├── config/
│   │   └── env.ts                  # Validação das variáveis de ambiente com Zod (falha no boot se inválido)
│   ├── plugins/
│   │   ├── prisma.ts               # Registra PrismaClient como fastify.prisma
│   │   ├── redis.ts                # Registra ioredis como fastify.redis
│   │   ├── session.ts              # Configura @fastify/session com connect-redis
│   │   └── cors.ts                 # Configura @fastify/cors
│   ├── hooks/
│   │   └── authenticate.ts         # Hook onRequest — protege todas as rotas (exceto /api/auth)
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.schema.ts      # Schemas Zod de register e login
│   │   │   ├── auth.service.ts     # registerUser, loginUser (bcrypt)
│   │   │   └── auth.controller.ts  # Rotas: POST /auth/register, /auth/login, /auth/logout, GET /auth/me
│   │   ├── users/
│   │   │   ├── users.schema.ts
│   │   │   ├── users.service.ts    # getAllUsers, deleteUser
│   │   │   └── users.controller.ts # GET /api/users, DELETE /api/users/:id
│   │   ├── projects/
│   │   │   ├── projects.schema.ts
│   │   │   ├── projects.service.ts # CRUD + métricas agregadas (Promise.all)
│   │   │   └── projects.controller.ts
│   │   ├── sprints/
│   │   │   ├── sprints.schema.ts
│   │   │   ├── sprints.service.ts
│   │   │   └── sprints.controller.ts
│   │   ├── tasks/
│   │   │   ├── tasks.schema.ts
│   │   │   ├── tasks.service.ts
│   │   │   └── tasks.controller.ts
│   │   └── comments/
│   │       ├── comments.schema.ts
│   │       ├── comments.service.ts
│   │       └── comments.controller.ts
│   └── server.ts                   # Entry point: registra plugins, hooks e módulos
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── tests/
│   └── auth.test.ts                # Testes de integração de autenticação
├── .env                            # Variáveis locais (nunca comitar)
├── .env.example                    # Template documentado das variáveis
├── tsconfig.json
└── package.json
```

### Convenções de nomes — Backend
- Arquivos de módulo: sempre em tripla (`<modulo>.schema.ts`, `<modulo>.service.ts`, `<modulo>.controller.ts`)
- Plugins Fastify: um arquivo por plugin em `src/plugins/`
- Rotas prefixadas com `/api/` — exceto `/api/auth/` que é público
- Nomes de funções de serviço: verbos em inglês (`createProject`, `deleteUser`, `getProjectById`)

---

## Pacote Compartilhado — `packages/types`

```
packages/types/
├── src/
│   ├── schemas/
│   │   ├── user.schema.ts
│   │   ├── project.schema.ts
│   │   ├── sprint.schema.ts
│   │   ├── task.schema.ts
│   │   └── comment.schema.ts
│   └── index.ts                    # Re-exporta tudo
├── tsconfig.json
└── package.json                    # name: "@taskflow/types"
```

---

## Variáveis de Ambiente

### `apps/api/.env`
```
DATABASE_URL=           # Connection string do Supabase
REDIS_URL=              # URL do Upstash Redis
SESSION_SECRET=         # String aleatória longa (mínimo 32 chars)
PORT=3333
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
```

### `apps/web/.env`
```
VITE_API_URL=http://localhost:3333
```

---

## Regras Gerais de Estrutura
- Nunca crie arquivos fora das pastas definidas acima sem justificativa
- Nunca importe de `apps/web` para `apps/api` ou vice-versa — use `packages/types` para compartilhar
- Arquivos de teste ficam em `tests/` dentro do app correspondente, ou co-localizados com sufixo `.test.ts`
- Arquivos `.env` nunca são commitados — apenas `.env.example`
