# Requirements Document

## Introduction

Esta spec cobre a inicialização completa do monorepo TaskFlow com pnpm workspaces. O objetivo é ter três pacotes funcionais e corretamente integrados: `apps/web` (React + Vite + TypeScript + Tailwind CSS v4 + React Router + TanStack Query + Zustand + @dnd-kit), `apps/api` (Fastify + TypeScript + Prisma + PostgreSQL via Supabase + Redis via Upstash + sessões + bcrypt), e `packages/types` (schemas Zod compartilhados). Ao final da setup, ambos os apps devem inicializar sem erros, o script `dev` da raiz deve subir frontend e backend simultaneamente, e o backend deve rejeitar o boot se as variáveis de ambiente obrigatórias estiverem ausentes ou inválidas.

---

## Glossary

- **Monorepo**: repositório único gerenciado com pnpm workspaces contendo `apps/web`, `apps/api` e `packages/types`
- **Web App**: aplicação frontend localizada em `apps/web`, construída com React + Vite
- **API App**: aplicação backend localizada em `apps/api`, construída com Fastify
- **Types Package**: pacote compartilhado `@taskflow/types` localizado em `packages/types`
- **Env Validator**: módulo `apps/api/src/config/env.ts` responsável por validar variáveis de ambiente via Zod no boot
- **Prisma Plugin**: plugin Fastify que registra o `PrismaClient` como `fastify.prisma`
- **Redis Plugin**: plugin Fastify que registra o cliente `ioredis` como `fastify.redis`
- **Session Plugin**: plugin Fastify que configura `@fastify/session` com `connect-redis` como store
- **CORS Plugin**: plugin Fastify que configura `@fastify/cors` com a origem definida em `CORS_ORIGIN`
- **MCP Config**: arquivo `.kiro/mcp.json` que registra o servidor MCP do Supabase

---

## Requirements

### Requirement 1 — Estrutura e Configuração do Monorepo

**User Story:** As a developer, I want the monorepo root configured with pnpm workspaces and a unified dev script, so that I can start both apps with a single command.

#### Acceptance Criteria

1. THE Monorepo SHALL declare `apps/*` e `packages/*` como workspaces no arquivo `pnpm-workspace.yaml`.
2. THE Monorepo SHALL definir um script `dev` na raiz que executa `pnpm --parallel -r dev`, iniciando `apps/web` e `apps/api` simultaneamente.
3. THE Monorepo SHALL definir scripts `build`, `lint` e `typecheck` na raiz que executam o comando equivalente recursivamente em todos os workspaces via `pnpm -r`.
4. THE Monorepo SHALL exigir `node >= 20.0.0` e `pnpm >= 9.0.0` no campo `engines` do `package.json` raiz.

---

### Requirement 2 — Inicialização do `apps/web`

**User Story:** As a developer, I want `apps/web` bootstrapped with all required frontend dependencies and configuration files, so that the React application compiles and renders correctly from the start.

#### Acceptance Criteria

1. THE Web App SHALL listar como dependências de produção: `react@19.x`, `react-dom@19.x`, `react-router@7.x`, `@tanstack/react-query@5.x`, `zustand@5.x`, `axios@1.x`, `@dnd-kit/core` e `@dnd-kit/sortable`.
2. THE Web App SHALL listar como dependências de desenvolvimento: `typescript`, `vite@8.x`, `@vitejs/plugin-react`, `@tailwindcss/vite@4.x`, `tailwindcss@4.x` e `@types/react` e `@types/react-dom`.
3. THE Web App SHALL conter um arquivo `vite.config.ts` que registra `@vitejs/plugin-react` e `@tailwindcss/vite` como plugins do Vite.
4. THE Web App SHALL conter um arquivo `tsconfig.json` com `strict: true`, `target: "ESNext"`, `module: "ESNext"` e `moduleResolution: "Bundler"`.
5. THE Web App SHALL conter um arquivo `src/main.tsx` que monta o componente raiz no elemento com `id="root"` do `index.html`.
6. THE Web App SHALL conter um arquivo `src/App.tsx` com um componente funcional `App` exportado como default.
7. THE Web App SHALL conter um arquivo `.env.example` documentando a variável `VITE_API_URL`.
8. THE Web App SHALL conter um arquivo `src/lib/api.ts` que exporta uma instância do axios configurada com `baseURL` lida de `import.meta.env.VITE_API_URL`.
9. WHEN o comando `pnpm dev` for executado em `apps/web`, THE Web App SHALL inicializar o servidor de desenvolvimento Vite sem erros de compilação.

---

### Requirement 3 — Inicialização do `apps/api`

**User Story:** As a developer, I want `apps/api` bootstrapped with Fastify, Prisma, Redis, session management, and all required plugins registered, so that the backend starts cleanly and is ready for route implementation.

#### Acceptance Criteria

1. THE API App SHALL listar como dependências de produção: `fastify@5.x`, `@fastify/cookie`, `@fastify/session`, `@fastify/cors`, `@prisma/client@6.x`, `ioredis@6.x`, `connect-redis@10.x`, `bcrypt@6.x`, `zod@4.x` e `@taskflow/types`.
2. THE API App SHALL listar como dependências de desenvolvimento: `typescript`, `tsx@4.x`, `prisma@6.x`, `@types/bcrypt` e `vitest`.
3. THE API App SHALL conter um arquivo `src/server.ts` que registra os plugins CORS Plugin, Prisma Plugin, Redis Plugin e Session Plugin antes de registrar qualquer rota.
4. THE API App SHALL conter um arquivo `prisma/schema.prisma` com `provider = "postgresql"` e `url = env("DATABASE_URL")`.
5. THE API App SHALL conter um arquivo `.env.example` documentando as variáveis: `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `PORT`, `NODE_ENV` e `CORS_ORIGIN`.
6. THE API App SHALL conter um script `dev` no `package.json` que executa `tsx watch src/server.ts`.
7. WHEN o comando `pnpm dev` for executado em `apps/api` com todas as variáveis de ambiente válidas presentes, THE API App SHALL inicializar e imprimir uma mensagem de confirmação de porta no stdout sem lançar exceções.

---

### Requirement 4 — Validação de Variáveis de Ambiente no Boot

**User Story:** As a developer, I want the API to fail immediately at startup if any required environment variable is missing or invalid, so that misconfiguration is caught early rather than at runtime.

#### Acceptance Criteria

1. THE Env Validator SHALL validar, via schema Zod, as variáveis: `DATABASE_URL` (string não-vazia), `REDIS_URL` (string não-vazia), `SESSION_SECRET` (string com mínimo de 32 caracteres), `PORT` (string que converte para número inteiro), `NODE_ENV` (enum: `development`, `production`, `test`) e `CORS_ORIGIN` (string não-vazia).
2. WHEN o processo do backend iniciar com uma ou mais variáveis de ambiente obrigatórias ausentes, THE Env Validator SHALL lançar um erro descritivo listando os campos inválidos e encerrar o processo antes de registrar qualquer plugin.
3. WHEN o processo do backend iniciar com todas as variáveis de ambiente válidas, THE Env Validator SHALL exportar o objeto de configuração tipado para uso nos plugins e módulos.
4. THE API App SHALL importar e executar o Env Validator como primeira instrução em `src/server.ts`, antes de qualquer outra importação de plugin ou módulo.

---

### Requirement 5 — Plugins Fastify

**User Story:** As a developer, I want each infrastructure concern (database, cache, session, CORS) encapsulated in a dedicated Fastify plugin, so that `server.ts` stays clean and each concern is testable in isolation.

#### Acceptance Criteria

1. THE Prisma Plugin SHALL instanciar um `PrismaClient`, registrá-lo em `fastify.prisma` via `fastify.decorate` e chamar `fastify.prisma.$disconnect()` no hook `onClose` do servidor.
2. THE Redis Plugin SHALL instanciar um cliente `ioredis` usando a variável `REDIS_URL`, registrá-lo em `fastify.redis` via `fastify.decorate` e chamar `fastify.redis.quit()` no hook `onClose` do servidor.
3. THE Session Plugin SHALL configurar `@fastify/session` com `store` apontando para o Redis Plugin, `secret` lido de `SESSION_SECRET`, `cookie.secure` definido como `true` quando `NODE_ENV === "production"` e `saveUninitialized: false`.
4. THE CORS Plugin SHALL configurar `@fastify/cors` com `origin` lido de `CORS_ORIGIN` e `credentials: true`.
5. IF um plugin falhar ao registrar, THEN THE API App SHALL encerrar o processo com código de saída não-zero e imprimir a mensagem de erro no stderr.

---

### Requirement 6 — Pacote Compartilhado `@taskflow/types`

**User Story:** As a developer, I want a shared `@taskflow/types` package with Zod schemas for all domain entities, so that frontend and backend share identical validation logic with zero duplication.

#### Acceptance Criteria

1. THE Types Package SHALL ter `"name": "@taskflow/types"` no `package.json` e declarar `zod@4.x` como peer dependency.
2. THE Types Package SHALL exportar schemas Zod para as entidades: `User`, `Project`, `ProjectMember`, `Sprint`, `Task` e `Comment`.
3. THE Types Package SHALL exportar os tipos TypeScript inferidos de cada schema via `z.infer<typeof Schema>`.
4. THE Types Package SHALL conter um arquivo `src/index.ts` que re-exporta todos os schemas e tipos das subpastas de schemas.
5. THE Types Package SHALL conter um `tsconfig.json` com `strict: true` e sem dependências de APIs do DOM ou do Node.js, garantindo código isomórfico.
6. WHEN `@taskflow/types` for importado em `apps/web` ou em `apps/api`, THE Types Package SHALL resolver corretamente sem erros de módulo não encontrado.

---

### Requirement 7 — Schemas Zod de Domínio

**User Story:** As a developer, I want each domain entity schema to reflect the data model defined in the product rules, so that validation is consistent with the database schema and business rules.

#### Acceptance Criteria

1. THE Types Package SHALL definir o schema `UserSchema` com os campos: `id` (string uuid), `name` (string não-vazia), `email` (string email), `role` (enum: `ADMIN`, `MANAGER`, `MEMBER`) e `createdAt` (string datetime).
2. THE Types Package SHALL definir o schema `ProjectSchema` com os campos: `id` (string uuid), `name` (string não-vazia), `description` (string opcional), `ownerId` (string uuid) e `createdAt` (string datetime).
3. THE Types Package SHALL definir o schema `SprintSchema` com os campos: `id` (string uuid), `projectId` (string uuid), `name` (string não-vazia), `status` (enum: `PLANNED`, `IN_PROGRESS`, `DONE`), `startDate` (string datetime opcional) e `endDate` (string datetime opcional).
4. THE Types Package SHALL definir o schema `TaskSchema` com os campos: `id` (string uuid), `projectId` (string uuid), `sprintId` (string uuid opcional), `title` (string não-vazia), `description` (string opcional), `status` (enum: `backlog`, `todo`, `doing`, `testing`, `review`, `done`), `priority` (enum: `low`, `medium`, `high`), `assignedToUserId` (string uuid opcional), `dueDate` (string datetime opcional) e `createdAt` (string datetime).
5. THE Types Package SHALL definir o schema `CommentSchema` com os campos: `id` (string uuid), `taskId` (string uuid), `authorId` (string uuid), `content` (string não-vazia) e `createdAt` (string datetime).
6. THE Types Package SHALL definir o schema `ProjectMemberSchema` com os campos: `projectId` (string uuid), `userId` (string uuid) e `joinedAt` (string datetime).

---

### Requirement 8 — Configuração de TypeScript Paths

**User Story:** As a developer, I want TypeScript path aliases configured so that `@taskflow/types` resolves correctly across all packages without requiring relative path imports.

#### Acceptance Criteria

1. THE Web App SHALL conter no `tsconfig.json` um campo `paths` mapeando `@taskflow/types` para o diretório `src` do Types Package via caminho relativo.
2. THE API App SHALL conter no `tsconfig.json` um campo `paths` mapeando `@taskflow/types` para o diretório `src` do Types Package via caminho relativo.
3. WHEN o TypeScript compilar `apps/web` ou `apps/api`, THE Web App e THE API App SHALL resolver importações de `@taskflow/types` sem erros de tipo `TS2307 (Cannot find module)`.

---

### Requirement 9 — Conexão com Supabase via Prisma

**User Story:** As a developer, I want Prisma configured to connect to the Supabase PostgreSQL database so that migrations and queries work against the correct database from day one.

#### Acceptance Criteria

1. THE API App SHALL conter um `prisma/schema.prisma` com `datasource db` usando `provider = "postgresql"` e `url = env("DATABASE_URL")`.
2. THE API App SHALL conter um `prisma/schema.prisma` com `generator client` usando `provider = "prisma-client-js"`.
3. WHEN o comando `pnpm prisma migrate dev` for executado em `apps/api` com uma `DATABASE_URL` válida, THE API App SHALL aplicar as migrations sem erros de conexão.
4. THE Prisma Plugin SHALL chamar `fastify.prisma.$connect()` durante o registro do plugin e tratar falhas de conexão lançando um erro que encerra o processo.

---

### Requirement 10 — Configuração do Supabase MCP

**User Story:** As a developer, I want the Supabase MCP server registered in `.kiro/mcp.json` so that AI-assisted database introspection and query tooling is available from the start.

#### Acceptance Criteria

1. THE Monorepo SHALL conter um arquivo `.kiro/mcp.json` com uma entrada para o servidor MCP do Supabase, identificado pela chave `supabase`.
2. THE Monorepo SHALL configurar o servidor MCP do Supabase com o comando `npx` e os argumentos `["-y", "@supabase/mcp-server-supabase@latest", "--supabase-url", "<SUPABASE_URL>", "--supabase-key", "<SUPABASE_SERVICE_KEY>"]`, onde os valores são substituídos pelas variáveis de ambiente correspondentes.
3. THE Monorepo SHALL incluir `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` no arquivo `.env.example` do `apps/api` como variáveis documentadas mas não obrigatórias para o boot da API.
