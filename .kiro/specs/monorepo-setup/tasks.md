# Plano de Implementação: Monorepo Setup

## Visão Geral

Configuração completa do monorepo pnpm com `apps/web`, `apps/api` e `packages/types`. Ao final, ambos os apps inicializam sem erros, o schema Prisma está atualizado com tipos corretos, e o pacote compartilhado `@taskflow/types` resolve em ambos os apps.

## Tarefas

- [ ] 1. Configurar raiz do monorepo
  - [ ] 1.1 Criar `pnpm-workspace.yaml` declarando `apps/*` e `packages/*` como workspaces
    - Conteúdo: `packages: ['apps/*', 'packages/*']`
    - _Requisitos: 1.1_

  - [ ] 1.2 Criar `package.json` raiz com engines, scripts dev/build/lint/typecheck
    - `dev`: `pnpm --parallel -r dev`
    - `build`, `lint`, `typecheck`: `pnpm -r <comando>`
    - engines: `node >= 20.0.0`, `pnpm >= 9.0.0`
    - _Requisitos: 1.1, 1.2, 1.3, 1.4_

- [ ] 2. Configurar `packages/types`
  - [ ] 2.1 Criar `packages/types/package.json` com name `@taskflow/types` e zod como peerDependency
    - `"main": "./src/index.ts"`, `"types": "./src/index.ts"`
    - _Requisitos: 6.1_

  - [ ] 2.2 Criar `packages/types/tsconfig.json` com strict true, sem APIs de DOM ou Node
    - _Requisitos: 6.5_

  - [ ] 2.3 Criar `packages/types/src/schemas/user.schema.ts` com `UserSchema` e tipo inferido
    - Campos: `id` (uuid), `name` (string), `email` (email), `role` (enum ADMIN/MANAGER/MEMBER), `createdAt` (datetime)
    - Exportar `UserSchema` e tipo `User`
    - _Requisitos: 7.1_

  - [ ] 2.4 Criar `packages/types/src/schemas/project.schema.ts` com `ProjectSchema`
    - Campos: `id`, `name`, `description?`, `ownerId`, `createdAt`
    - _Requisitos: 7.2_

  - [ ] 2.5 Criar `packages/types/src/schemas/sprint.schema.ts` com `SprintSchema`
    - Campos: `id`, `projectId`, `name`, `status` (enum PLANNED/IN_PROGRESS/DONE), `startDate?`, `endDate?`
    - _Requisitos: 7.3_

  - [ ] 2.6 Criar `packages/types/src/schemas/task.schema.ts` com `TaskSchema`
    - Campos: `id`, `projectId`, `sprintId?`, `title`, `description?`, `status` (enum backlog/todo/doing/testing/review/done), `priority` (enum low/medium/high), `assignedToUserId?`, `dueDate?`, `createdAt`
    - _Requisitos: 7.4_

  - [ ] 2.7 Criar `packages/types/src/schemas/comment.schema.ts` com `CommentSchema`
    - Campos: `id`, `taskId`, `authorId`, `content` (string não-vazia), `createdAt`
    - _Requisitos: 7.5_

  - [ ] 2.8 Criar `packages/types/src/schemas/projectMember.schema.ts` com `ProjectMemberSchema`
    - Campos: `projectId`, `userId`, `joinedAt`
    - _Requisitos: 7.6_

  - [ ] 2.9 Criar `packages/types/src/index.ts` re-exportando todos os schemas e tipos
    - `export * from './schemas/user.schema'`
    - Repetir para todos os schemas
    - _Requisitos: 6.4_

- [ ] 3. Configurar `apps/web`
  - [ ] 3.1 Criar `apps/web/package.json` com dependências de produção e desenvolvimento corretas
    - Deps: react@19, react-dom@19, react-router@7, @tanstack/react-query@5, zustand@5, axios@1, @dnd-kit/core, @dnd-kit/sortable, `@taskflow/types: workspace:*`
    - DevDeps: typescript, vite@8, @vitejs/plugin-react, @tailwindcss/vite@4, tailwindcss@4, @types/react, @types/react-dom
    - _Requisitos: 2.1, 2.2_

  - [ ] 3.2 Criar `apps/web/vite.config.ts` com plugins react e tailwindcss, e alias `@taskflow/types`
    - _Requisitos: 2.3, 8.1_

  - [ ] 3.3 Criar `apps/web/tsconfig.json` com strict true, target ESNext, moduleResolution Bundler, paths para @taskflow/types
    - _Requisitos: 2.4, 8.1_

  - [ ] 3.4 Criar `apps/web/index.html` com div#root e script apontando para `src/main.tsx`
    - _Requisitos: 2.5_

  - [ ] 3.5 Criar `apps/web/src/main.tsx` montando o componente App no elemento `#root`
    - _Requisitos: 2.5_

  - [ ] 3.6 Criar `apps/web/src/App.tsx` com componente funcional App exportado como default
    - _Requisitos: 2.6_

  - [ ] 3.7 Criar `apps/web/src/lib/api.ts` com instância axios usando `import.meta.env.VITE_API_URL` como baseURL
    - `withCredentials: true` para enviar cookies de sessão
    - _Requisitos: 2.8_

  - [ ] 3.8 Criar `apps/web/.env.example` documentando `VITE_API_URL=http://localhost:3001`
    - _Requisitos: 2.7_

- [ ] 4. Configurar `apps/api`
  - [ ] 4.1 Criar `apps/api/package.json` com dependências de produção e desenvolvimento corretas
    - Deps: fastify@5, @fastify/cookie, @fastify/session, @fastify/cors, @prisma/client@6, ioredis@6, connect-redis@10, bcrypt@6, zod@4, fastify-plugin, `@taskflow/types: workspace:*`
    - DevDeps: typescript, tsx@4, prisma@6, @types/bcrypt, vitest
    - Scripts: `dev: tsx watch src/server.ts`, `build: tsc`, `typecheck: tsc --noEmit`
    - _Requisitos: 3.1, 3.2, 3.6_

  - [ ] 4.2 Criar `apps/api/tsconfig.json` com strict true, target ES2022, paths para @taskflow/types
    - _Requisitos: 8.2_

  - [ ] 4.3 Criar `apps/api/src/config/env.ts` com schema Zod validando todas as variáveis obrigatórias
    - Variáveis: DATABASE_URL, REDIS_URL, SESSION_SECRET (min 32), PORT (transforma em número), NODE_ENV (enum), CORS_ORIGIN
    - Usar `safeParse`, se inválido: `console.error` + `process.exit(1)`
    - _Requisitos: 4.1, 4.2, 4.3_

  - [ ] 4.4 Criar `apps/api/src/plugins/prisma.ts` com PrismaClient decorado em `fastify.prisma`
    - Chamar `$connect()` no registro e `$disconnect()` no `onClose`
    - _Requisitos: 5.1, 9.4_

  - [ ] 4.5 Criar `apps/api/src/plugins/redis.ts` com ioredis decorado em `fastify.redis`
    - Chamar `redis.quit()` no `onClose`
    - _Requisitos: 5.2_

  - [ ] 4.6 Criar `apps/api/src/plugins/session.ts` configurando @fastify/session com RedisStore
    - `cookie.secure: true` em produção, `httpOnly: true`, `saveUninitialized: false`
    - _Requisitos: 5.3_

  - [ ] 4.7 Criar `apps/api/src/plugins/cors.ts` configurando @fastify/cors com origin e credentials
    - _Requisitos: 5.4_

  - [ ] 4.8 Criar `apps/api/src/server.ts` registrando plugins na ordem correta e iniciando o servidor
    - Primeira instrução: importar `env` de `./config/env`
    - Ordem: cors → prisma → redis → session → rotas
    - _Requisitos: 3.3, 4.4_

  - [ ] 4.9 Criar `apps/api/prisma/schema.prisma` com datasource postgresql, generator client e todos os models
    - Corrigir: `dueDate` como `DateTime?`, `SprintStatus` como enum, `ProjectMember` com `userId`
    - _Requisitos: 3.4, 9.1, 9.2_

  - [ ] 4.10 Criar `apps/api/.env.example` documentando DATABASE_URL, REDIS_URL, SESSION_SECRET, PORT, NODE_ENV, CORS_ORIGIN, SUPABASE_URL, SUPABASE_SERVICE_KEY
    - _Requisitos: 3.5, 10.3_

- [ ] 5. Configurar MCP do Supabase
  - [ ] 5.1 Criar `.kiro/mcp.json` com entrada para o servidor MCP do Supabase
    - Usar npx com @supabase/mcp-server-supabase@latest e placeholders para SUPABASE_URL e SUPABASE_SERVICE_KEY
    - _Requisitos: 10.1, 10.2_

- [ ] 6. Checkpoint — Verificar Configuração
  - Garantir que todos os arquivos de configuração estejam criados e sem erros de TypeScript.
  - Executar `pnpm install` na raiz para instalar todas as dependências.
  - Verificar que `@taskflow/types` resolve corretamente em ambos os apps.
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- Cada tarefa referencia requisitos específicos para rastreabilidade
- O schema Prisma corrigido é fundamental — `dueDate` como DateTime evita bugs de comparação

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2", "3.1", "4.1", "4.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "3.2", "3.3", "4.3"] },
    { "id": 3, "tasks": ["2.9", "3.4", "3.5", "3.6", "3.7", "3.8", "4.4", "4.5", "4.6", "4.7", "4.9", "4.10"] },
    { "id": 4, "tasks": ["4.8", "5.1"] }
  ]
}
```
