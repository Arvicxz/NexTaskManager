# Design Document — Monorepo Setup

## Visão Geral

O TaskFlow é um monorepo pnpm com três pacotes: `apps/web` (frontend React), `apps/api` (backend Fastify) e `packages/types` (schemas Zod compartilhados). Esta spec define a estrutura completa de arquivos, as configurações de cada pacote, o fluxo de boot do servidor e o schema Prisma corrigido.

---

## Estrutura Completa do Monorepo

```
taskflow-rewrite/
├── pnpm-workspace.yaml
├── package.json                    # scripts dev/build/lint/typecheck da raiz
├── .kiro/
│   └── mcp.json                    # Supabase MCP config
├── apps/
│   ├── web/
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── tsconfig.json
│   │   ├── index.html
│   │   ├── .env.example
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       └── lib/
│   │           └── api.ts
│   └── api/
│       ├── package.json
│       ├── tsconfig.json
│       ├── .env.example
│       ├── prisma/
│       │   └── schema.prisma
│       └── src/
│           ├── server.ts
│           ├── config/
│           │   └── env.ts
│           └── plugins/
│               ├── prisma.ts
│               ├── redis.ts
│               ├── session.ts
│               └── cors.ts
└── packages/
    └── types/
        ├── package.json
        ├── tsconfig.json
        └── src/
            ├── index.ts
            └── schemas/
                ├── user.schema.ts
                ├── project.schema.ts
                ├── sprint.schema.ts
                ├── task.schema.ts
                ├── comment.schema.ts
                └── projectMember.schema.ts
```

---

## Decisões de Arquitetura

### pnpm Workspaces

O arquivo `pnpm-workspace.yaml` declara `apps/*` e `packages/*` como workspaces. O pnpm resolve `@taskflow/types` pelo campo `name` no `packages/types/package.json` sem publicação em registry — basta adicionar `"@taskflow/types": "workspace:*"` nas dependências de `apps/web` e `apps/api`.

### TypeScript Paths

Cada app define no `tsconfig.json` um alias `"@taskflow/types": ["../../packages/types/src"]`. O Vite resolve o alias via `vite.config.ts` com `resolve.alias`. O `tsx` do backend resolve via `tsconfig.json` paths nativos.

### Fluxo de Boot do Servidor

```
src/server.ts
  │
  ├── import env from './config/env.ts'   ← 1º: valida .env, lança erro e mata processo se inválido
  │
  ├── fastify()                           ← 2º: cria instância Fastify
  │
  ├── register(corsPlugin)                ← 3º: CORS antes de session
  ├── register(prismaPlugin)              ← 4º: conecta Prisma
  ├── register(redisPlugin)               ← 5º: conecta Redis
  ├── register(sessionPlugin)             ← 6º: session usa Redis (deve ser após Redis)
  │
  ├── register(routes...)                 ← 7º: rotas registradas após todos os plugins
  │
  └── fastify.listen({ port: env.PORT })  ← 8º: escuta porta
```

### Validação de Ambiente com Zod

```typescript
// apps/api/src/config/env.ts
import { z } from 'zod'

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  PORT: z.string().regex(/^\d+$/).transform(Number),
  NODE_ENV: z.enum(['development', 'production', 'test']),
  CORS_ORIGIN: z.string().min(1),
})

const parsed = EnvSchema.safeParse(process.env)
if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:', parsed.error.flatten())
  process.exit(1)
}

export const env = parsed.data
```

---

## Schema Prisma Atualizado

Correções aplicadas em relação ao schema original:
1. `dueDate` de `String` para `DateTime?` — evita bugs de comparação de data
2. `Sprint.status` de `String` para enum `SprintStatus` com valores `PLANNED`, `IN_PROGRESS`, `DONE`
3. `ProjectMember.userEmail` substituído por `userId` (FK para `User.id`) — relação normalizada
4. `Task.column` removido — `status` é suficiente para determinar a coluna Kanban

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  ADMIN
  MANAGER
  MEMBER
}

enum SprintStatus {
  PLANNED
  IN_PROGRESS
  DONE
}

enum TaskStatus {
  backlog
  todo
  doing
  testing
  review
  done
}

enum TaskPriority {
  low
  medium
  high
}

model User {
  id             String    @id @default(uuid())
  name           String
  email          String    @unique
  password       String
  role           Role      @default(MEMBER)
  avatarUrl      String?
  createdAt      DateTime  @default(now())

  ownedProjects  Project[]         @relation("ProjectOwner")
  memberships    ProjectMember[]
  createdTasks   Task[]            @relation("TaskCreator")
  assignedTasks  Task[]            @relation("TaskAssignee")
  updatedTasks   Task[]            @relation("TaskUpdater")
  comments       Comment[]
  sprints        Sprint[]
}

model Project {
  id          String    @id @default(uuid())
  name        String
  description String?
  ownerId     String
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  owner       User            @relation("ProjectOwner", fields: [ownerId], references: [id])
  members     ProjectMember[]
  tasks       Task[]
  sprints     Sprint[]

  @@index([ownerId])
}

model ProjectMember {
  id        String   @id @default(uuid())
  projectId String
  userId    String
  joinedAt  DateTime @default(now())

  project   Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([projectId, userId])
  @@index([projectId])
  @@index([userId])
}

model Sprint {
  id        String       @id @default(uuid())
  name      String
  startDate DateTime?
  endDate   DateTime?
  status    SprintStatus @default(PLANNED)
  createdAt DateTime     @default(now())
  projectId String?
  userId    String

  project   Project? @relation(fields: [projectId], references: [id], onDelete: Cascade)
  creator   User     @relation(fields: [userId], references: [id])
  tasks     Task[]

  @@index([projectId])
  @@index([userId])
}

model Task {
  id                String       @id @default(uuid())
  title             String
  description       String?
  status            TaskStatus   @default(backlog)
  priority          TaskPriority @default(medium)
  responsible       String?
  progress          Int          @default(0)
  dueDate           DateTime?
  inSprint          Boolean      @default(false)
  completedInSprint Boolean      @default(false)
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  projectId         String
  sprintId          String?
  userId            String
  assignedToUserId  String?
  updatedByUserId   String?

  project           Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  sprint            Sprint?   @relation(fields: [sprintId], references: [id])
  creator           User      @relation("TaskCreator", fields: [userId], references: [id])
  assignee          User?     @relation("TaskAssignee", fields: [assignedToUserId], references: [id])
  updater           User?     @relation("TaskUpdater", fields: [updatedByUserId], references: [id])
  comments          Comment[]

  @@index([projectId])
  @@index([sprintId])
  @@index([userId])
  @@index([assignedToUserId])
  @@index([projectId, status, createdAt])
  @@index([projectId, sprintId, status])
  @@index([projectId, dueDate])
}

model Comment {
  id        String   @id @default(uuid())
  text      String
  createdAt DateTime @default(now())
  taskId    String
  userId    String

  task      Task     @relation(fields: [taskId], references: [id], onDelete: Cascade)
  author    User     @relation(fields: [userId], references: [id])

  @@index([taskId])
}
```

---

## Configurações de Arquivos Chave

### `pnpm-workspace.yaml`
```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

### `package.json` raiz
```json
{
  "name": "taskflow-rewrite",
  "private": true,
  "engines": { "node": ">=20.0.0", "pnpm": ">=9.0.0" },
  "scripts": {
    "dev": "pnpm --parallel -r dev",
    "build": "pnpm -r build",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck"
  }
}
```

### `apps/web/vite.config.ts`
```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@taskflow/types': path.resolve(__dirname, '../../packages/types/src'),
    },
  },
})
```

### `apps/web/tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "jsx": "react-jsx",
    "paths": {
      "@taskflow/types": ["../../packages/types/src"]
    }
  }
}
```

### `apps/api/tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "strict": true,
    "outDir": "dist",
    "paths": {
      "@taskflow/types": ["../../packages/types/src"]
    }
  }
}
```

### `packages/types/package.json`
```json
{
  "name": "@taskflow/types",
  "version": "0.0.1",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "peerDependencies": {
    "zod": "^4.0.0"
  }
}
```

### Plugin Prisma (`apps/api/src/plugins/prisma.ts`)
```typescript
import fp from 'fastify-plugin'
import { PrismaClient } from '@prisma/client'

export default fp(async (fastify) => {
  const prisma = new PrismaClient()
  await prisma.$connect()
  fastify.decorate('prisma', prisma)
  fastify.addHook('onClose', async () => { await prisma.$disconnect() })
})
```

### Plugin Redis (`apps/api/src/plugins/redis.ts`)
```typescript
import fp from 'fastify-plugin'
import { Redis } from 'ioredis'
import { env } from '../config/env.js'

export default fp(async (fastify) => {
  const redis = new Redis(env.REDIS_URL)
  fastify.decorate('redis', redis)
  fastify.addHook('onClose', async () => { await redis.quit() })
})
```

### Plugin Session (`apps/api/src/plugins/session.ts`)
```typescript
import fp from 'fastify-plugin'
import fastifySession from '@fastify/session'
import fastifyCookie from '@fastify/cookie'
import { RedisStore } from 'connect-redis'
import { env } from '../config/env.js'

export default fp(async (fastify) => {
  await fastify.register(fastifyCookie)
  await fastify.register(fastifySession, {
    secret: env.SESSION_SECRET,
    cookie: {
      secure: env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 86400000,
    },
    store: new RedisStore({ client: fastify.redis }),
    saveUninitialized: false,
  })
})
```

---

## Como o pnpm Resolve `@taskflow/types`

1. `packages/types/package.json` declara `"name": "@taskflow/types"`
2. `apps/web/package.json` e `apps/api/package.json` declaram `"@taskflow/types": "workspace:*"`
3. O pnpm cria um link simbólico em `node_modules/@taskflow/types` apontando para `packages/types`
4. O TypeScript resolve via `paths` no `tsconfig.json`, apontando para `packages/types/src`
5. O Vite resolve via `resolve.alias` no `vite.config.ts`

---

## Propriedades de Corretude

Não se aplica a esta spec (infraestrutura/configuração sem lógica de negócio testável via propriedades).
