# Design Document — Quality e Deploy

## Visão Geral

Esta spec cobre a camada de qualidade (testes de integração com Vitest + supertest) e o processo de deploy (build de produção, documentação, env vars). Os testes de integração exercitam os endpoints de auth com um servidor Fastify real iniciado pelo supertest.

---

## Arquitetura de Testes

### Estrutura de Arquivos

```
apps/api/
  src/
    __tests__/
      auth.integration.test.ts
      env.test.ts
  vitest.config.ts
```

### Configuração do Vitest

```typescript
// apps/api/vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./src/__tests__/setup.ts'],
    testTimeout: 15000,
  },
})
```

### Setup dos Testes

```typescript
// apps/api/src/__tests__/setup.ts
import { PrismaClient } from '@prisma/client'
import { beforeAll, afterAll, afterEach } from 'vitest'

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL } }
})

beforeAll(async () => {
  await prisma.$connect()
})

afterEach(async () => {
  // Limpa dados de teste em ordem (respeita FK)
  await prisma.comment.deleteMany()
  await prisma.task.deleteMany()
  await prisma.projectMember.deleteMany()
  await prisma.project.deleteMany()
  await prisma.sprint.deleteMany()
  await prisma.user.deleteMany()
})

afterAll(async () => {
  await prisma.$disconnect()
})
```

### Testes de Integração de Auth

```typescript
// auth.integration.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import supertest from 'supertest'
import { buildApp } from '../app'  // factory function que cria o app Fastify

// O server.ts deve ser refatorado para exportar buildApp()
// que registra plugins e rotas mas não chama fastify.listen()

describe('Auth Integration', () => {
  let app: FastifyInstance
  let agent: supertest.Agent  // preserva cookies entre requests

  beforeAll(async () => {
    app = await buildApp()
    agent = supertest.agent(app.server)
  })

  afterAll(async () => {
    await app.close()
  })

  it('POST /api/auth/register — retorna 201 com dados do usuário', async () => {
    const res = await agent.post('/api/auth/register').send({
      name: 'Test User', email: 'test@example.com', password: 'password123'
    })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'Test User', email: 'test@example.com', role: 'MEMBER' })
    expect(res.body).not.toHaveProperty('password')
  })

  it('POST /api/auth/register — retorna 409 com email duplicado', async () => {
    await agent.post('/api/auth/register').send({
      name: 'User', email: 'dup@example.com', password: 'password123'
    })
    const res = await agent.post('/api/auth/register').send({
      name: 'User 2', email: 'dup@example.com', password: 'password456'
    })
    expect(res.status).toBe(409)
  })

  it('POST /api/auth/login — retorna 200 e define cookie com credenciais válidas', async () => {
    await agent.post('/api/auth/register').send({
      name: 'Login User', email: 'login@example.com', password: 'password123'
    })
    const res = await agent.post('/api/auth/login').send({
      email: 'login@example.com', password: 'password123'
    })
    expect(res.status).toBe(200)
    expect(res.headers['set-cookie']).toBeDefined()
  })

  it('POST /api/auth/login — retorna 401 com senha incorreta', async () => {
    const res = await agent.post('/api/auth/login').send({
      email: 'login@example.com', password: 'wrongpassword'
    })
    expect(res.status).toBe(401)
  })

  it('POST /api/auth/logout — destrói sessão e retorna 200', async () => {
    // Login primeiro para ter sessão
    await agent.post('/api/auth/login').send({
      email: 'login@example.com', password: 'password123'
    })
    const res = await agent.post('/api/auth/logout')
    expect(res.status).toBe(200)
    // Verificar que /me retorna 401 depois
    const me = await agent.get('/api/auth/me')
    expect(me.status).toBe(401)
  })

  it('Rota protegida sem sessão retorna 401', async () => {
    const freshAgent = supertest.agent(app.server)  // sem cookies
    const res = await freshAgent.get('/api/projects')
    expect(res.status).toBe(401)
  })

  it('Rota protegida com sessão válida retorna 200', async () => {
    await agent.post('/api/auth/login').send({
      email: 'login@example.com', password: 'password123'
    })
    const res = await agent.get('/api/projects')
    expect(res.status).toBe(200)
  })
})
```

### Teste de Validação de Env

```typescript
// env.test.ts
import { describe, it, expect } from 'vitest'
import { execSync } from 'child_process'

describe('Env Validation', () => {
  it('falha no boot quando SESSION_SECRET está ausente', () => {
    let exitCode = 0
    let stderr = ''
    try {
      execSync('tsx src/config/env.ts', {
        env: { ...process.env, SESSION_SECRET: undefined },
        stdio: 'pipe',
      })
    } catch (e: any) {
      exitCode = e.status
      stderr = e.stderr?.toString() ?? ''
    }
    expect(exitCode).not.toBe(0)
    expect(stderr).toContain('SESSION_SECRET')
  })
})
```

---

## Refatoração: `buildApp` Factory

Para que os testes possam inicializar o app sem chamar `listen()`, o `server.ts` deve ser refatorado:

```typescript
// apps/api/src/app.ts (novo arquivo)
export async function buildApp() {
  const fastify = Fastify({ logger: false })
  await fastify.register(corsPlugin)
  await fastify.register(prismaPlugin)
  await fastify.register(redisPlugin)
  await fastify.register(sessionPlugin)
  fastify.addHook('onRequest', authenticate)
  await fastify.register(authRoutes, { prefix: '/api/auth' })
  await fastify.register(projectRoutes, { prefix: '/api/projects' })
  // ... outras rotas
  return fastify
}

// apps/api/src/server.ts
import { buildApp } from './app'
import { env } from './config/env'

const app = await buildApp()
await app.listen({ port: env.PORT, host: '0.0.0.0' })
console.log(`🚀 API rodando na porta ${env.PORT}`)
```

---

## Build de Produção

### Web (`apps/web`)

```json
// package.json
"scripts": {
  "build": "vite build",
  "preview": "vite preview"
}
```

### API (`apps/api`)

```json
// package.json
"scripts": {
  "build": "tsc",
  "start": "node dist/server.js"
}
```

```json
// tsconfig.json (adicionar)
"outDir": "dist",
"rootDir": "src"
```

---

## Documentação de Deploy (`README.md`)

### Estrutura do README

```markdown
# NexTask Manager

## O que é
Aplicação de gerenciamento de projetos estilo Scrum/Kanban.

## Pré-requisitos
- Node.js >= 20
- pnpm >= 9
- PostgreSQL (Supabase)
- Redis (Upstash)

## Rodar localmente
1. cp apps/api/.env.example apps/api/.env
2. cp apps/web/.env.example apps/web/.env
3. Preencher variáveis de ambiente
4. pnpm install
5. pnpm prisma migrate dev --prefix apps/api
6. pnpm dev

## Variáveis de Ambiente
[tabela com todas as variáveis]

## Estrutura do Monorepo
[árvore de diretórios simplificada]

## Deploy
Ordem: Supabase (DB) → Railway/Render (API) → Vercel (Web)
[passos detalhados]
```

---

## Propriedades de Corretude

Não se aplica — módulo de infraestrutura/qualidade sem lógica de negócio com propriedades universais testáveis via PBT.
