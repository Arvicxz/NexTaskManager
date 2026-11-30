# Stack Tecnológica

## Visão Geral
O NexTask Manager é uma aplicação full-stack de gerenciamento de projetos em monorepo. Sempre utilize os pacotes e convenções definidos aqui. Nunca introduza alternativas sem aprovação explícita do usuário.

---

## Ferramentas do Monorepo
- **Gerenciador de pacotes:** pnpm (workspaces)
- **Configuração do workspace:** `pnpm-workspace.yaml` na raiz
- **Pacotes:** `frontend`, `backend`, `packages/types`
- **Scripts da raiz:** `dev` (sobe os dois apps), `build`, `lint`

---

## Frontend — `frontend`

| Responsabilidade | Pacote | Versão |
|---|---|---|
| Framework | React | 19.x |
| Linguagem | TypeScript | 7.x |
| Build | Vite + @vitejs/plugin-react | 8.x |
| Estilização | Tailwind CSS v4 + @tailwindcss/vite | 4.x |
| Roteamento | React Router | 7.x |
| Estado do servidor | TanStack Query (@tanstack/react-query) | 5.x |
| Estado do cliente | Zustand | 5.x |
| Drag and drop | @dnd-kit/core + @dnd-kit/sortable | latest |
| Cliente HTTP | axios | 1.x |
| Validação | Zod (via @nextask/types) | 4.x |

### Convenções do Frontend
- Todos os componentes usam extensão `.tsx`
- Nunca use `any` — sempre tipifique corretamente ou use `unknown`
- A URL base da API sempre vem de `import.meta.env.VITE_API_URL` — nunca hardcode URLs
- Todas as chamadas à API passam por `src/lib/api.ts` (instância do axios)
- Estado do servidor (dados da API) fica no TanStack Query — nunca duplique no Zustand
- Estado de UI (projeto ativo, sidebar aberta, modais) fica nos stores do Zustand
- Use os schemas Zod de `@nextask/types` para validação de formulários no frontend
- Componentes ficam em `src/components/` (UI reutilizável) ou `src/features/` (domínio específico)
- Cada pasta de feature tem: `components/`, `hooks/`, `store/` (se necessário), `types.ts`
- Use `React.lazy` + `Suspense` para code splitting por rota

---

## Backend — `backend`

| Responsabilidade | Pacote | Versão |
|---|---|---|
| Framework | Fastify | 5.x |
| Linguagem | TypeScript | 7.x |
| Runtime (dev) | tsx | 4.x |
| ORM | Prisma | 6.x |
| Cliente do banco | @prisma/client | 6.x |
| Sessões | @fastify/session + @fastify/cookie | latest |
| Cliente Redis | ioredis | 6.x |
| Store de sessão | store customizada sobre ioredis | - |
| CORS | @fastify/cors | latest |
| Hash de senha | bcrypt | 6.x |
| Validação | Zod (via @nextask/types) | 4.x |
| Testes | Vitest + supertest | latest |

### Convenções do Backend
- Nunca use `any` — sempre tipifique corretamente
- Todos os inputs de rota (body, params, query) validados com schemas Zod de `@nextask/types`
- Verificações de RBAC sempre leem de `req.session.user.role` — nunca confie em role vindo do req.body ou query string
- Senhas sempre com hash bcrypt antes de salvar — nunca armazene texto puro
- Todas as variáveis de ambiente validadas na inicialização com Zod em `src/config/env.ts` — a aplicação falha imediatamente se mal configurada
- O Prisma é registrado como plugin Fastify (`fastify.prisma`) — nunca instancie o PrismaClient diretamente nos módulos
- O Redis é registrado como plugin Fastify (`fastify.redis`) — nunca instancie o ioredis diretamente nos módulos
- Módulos seguem o padrão: `<modulo>.schema.ts` → `<modulo>.service.ts` → `<modulo>.controller.ts`
- Deixe o Prisma cascade cuidar das deleções — sem cascatas manuais nos controllers
- NÃO sobrescreva `createdAt` ao atualizar o status de uma tarefa
- Valores de status do Sprint: `PLANNED`, `IN_PROGRESS`, `DONE` (enum — não usar strings em português)

---

## Compartilhado — `packages/types`

- Nome do pacote: `@nextask/types`
- Contém todos os schemas Zod para: User, Project, ProjectMember, Sprint, Task, Comment
- Exporta tipos TypeScript inferidos dos schemas Zod (`z.infer<typeof Schema>`)
- Tanto `frontend` quanto `backend` importam daqui — zero duplicação de schemas
- Nunca coloque lógica de UI ou código específico do Node.js aqui — deve ser isomórfico

---

## Banco de Dados
- **Engine:** PostgreSQL
- **Hospedagem:** Supabase
- **ORM:** Prisma com fluxo de migrations (`prisma migrate dev`)
- **Conexão:** via variável de ambiente `DATABASE_URL` (nunca hardcodada)

## Autenticação
- **Mecanismo:** sessões server-side armazenadas no Redis (Upstash)
- **Cookie:** HttpOnly, Secure em produção, SameSite=Lax
- **Senha:** bcrypt com 12 rounds de salt
- **Dados da sessão:** `{ id, name, email, role }` + metadados de controle (`sessionVersion`, `createdAt`, `lastSeen`, hash do User-Agent, IP) — nenhum dado sensível na sessão
- **Política de sessão:** ID regenerado no login; expiração por inatividade (`SESSION_IDLE_MINUTES`, padrão 30) e absoluta (`SESSION_ABSOLUTE_HOURS`, padrão 12); User-Agent divergente revoga a sessão
- **Revalidação:** a cada request a sessão é conferida contra o banco (`role`, `sessionVersion`, `disabledAt`) — a role da sessão nunca é a fonte da verdade
- **Logout:** sempre destruir a sessão no servidor (`req.session.destroy()`); `logout-all` incrementa `sessionVersion`
- **Rate limit:** em registro, logout, recuperação e troca de senha (sobre Redis)
- **Auditoria:** eventos de segurança gravados na tabela `AuditLog`

## Cache
- **Frontend:** o TanStack Query gerencia todo o cache automaticamente
- **Backend:** sem cache manual em memória — a classe MemoryCache do projeto original foi removida
- **Redis:** usado para sessões e contadores de rate limit, não para cache de aplicação
