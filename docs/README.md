# NexTask Manager

O NexTask Manager é uma aplicação web para gerenciar projetos no estilo Scrum/Kanban. Equipes organizam projetos, planejam sprints, acompanham tarefas em um quadro Kanban, comentam e veem métricas do andamento.

> Documentação do banco de dados: [database/README.md](database/README.md)

## Funcionalidades

| Área | O que faz |
|---|---|
| **Autenticação** | Cadastro, login e logout com sessão no servidor (cookie HttpOnly). Inclui troca de senha, "sair de todos os dispositivos" e recuperação de senha. |
| **Projetos** | Têm um dono e membros. Quem gere o projeto é o ADMIN ou o dono com papel MANAGER. |
| **Sprints** | Ciclos do projeto (`PLANNED` → `IN_PROGRESS` → `DONE`). Só uma sprint pode estar em andamento por projeto. |
| **Backlog** | Planejamento: mover tarefas entre o backlog e as sprints. |
| **Kanban** | Quadro com arrastar e soltar nas colunas A Fazer, Fazendo, Testando, Revisão e Concluído. |
| **Tarefas** | Título, descrição, status, prioridade, responsável, progresso e prazo. |
| **Comentários** | Ficam no banco e aparecem no detalhe da tarefa, em ordem cronológica. |
| **Dashboard** | Tarefas por status, carga por responsável, atrasos e ritmo da sprint. |
| **Relatórios** | Tabela filtrável com exportação para CSV (UTF-8 com BOM) e PDF (impressão do navegador). |
| **Usuários** (ADMIN) | Mudar papéis, desativar ou reativar contas, revogar sessões e atender pedidos de recuperação de senha. |
| **Auditoria** | Registro, apenas de inclusão, dos eventos de segurança: logins, mudanças de papel, exclusões etc. |

## Papéis (RBAC)

| Papel | Permissões |
|---|---|
| **ADMIN** | Vê e gerencia todos os projetos e acessa a tela de Usuários. |
| **MANAGER** | Cria projetos (e vira o dono deles). Gerencia os projetos que possui e vê aqueles em que é membro. |
| **MEMBER** | Vê os projetos em que é membro e trabalha com as tarefas deles. Não cria nem gerencia projetos. |

Todo cadastro público nasce como `MEMBER`. Só um ADMIN pode promover alguém a ADMIN, e precisa confirmar a própria senha para isso. As regras completas estão em [database/README.md](database/README.md#permissões-e-autorização).

## Arquitetura

```
NexTask-Manager/            monorepo pnpm
├── frontend/               React 19 + Vite + Tailwind v4 + TanStack Query + Zustand + dnd-kit
├── backend/                Fastify 5 + Prisma 6 (PostgreSQL) + sessões no Redis
│   ├── prisma/             schema.prisma e migrations
│   └── src/
│       ├── modules/        auth, projects, sprints, tasks, comments, users
│       ├── authorization/  regras de acesso por recurso (access.ts)
│       ├── security/       política de senha, sessão, rate limit e contas admin
│       ├── audit/          trilha de auditoria
│       └── mail/           envio de email (Resend), opcional
├── packages/types/         schemas Zod compartilhados (@nextask/types)
├── scripts/                start-redis.mjs (sobe o Redis local)
└── docs/                   esta documentação
```

- **Banco:** PostgreSQL (Supabase), acessado pelo Prisma.
- **Sessões:** Redis. Ele guarda só as sessões, não serve de cache da aplicação.
- **Validação:** schemas Zod compartilhados entre o frontend e o backend.

## API

Todas as rotas ficam sob `/api` e, exceto as públicas de autenticação, exigem sessão.

| Prefixo | Rotas |
|---|---|
| `/api/auth` | `POST register, login, logout, logout-all, change-password, forgot-password, reset-password` · `GET me` |
| `/api/projects` | `GET /` · `POST /` · `GET /:id` (traz os dados agregados do dashboard) · `PUT /:id` · `DELETE /:id` |
| `/api/sprints` | `GET /` · `POST /` · `PUT /:id` · `DELETE /:id` |
| `/api/tasks` | `GET /` · `POST /` · `PUT /:id` · `DELETE /:id` · `GET/POST /:id/comments` |
| `/api/users` | `GET /search` (ADMIN, MANAGER) · `GET /` · `DELETE /:id` · `PATCH /:id/role` · `POST /:id/disable`, `/:id/enable`, `/:id/revoke-sessions`, `/:id/reset-link` · `GET /reset-requests` (todas essas, exceto `/search`, são só do ADMIN) |
| `/health` | Verificação de saúde |

## Como rodar

Requisitos: Node 20 ou superior, pnpm 9 ou superior, PostgreSQL e Redis.

```bash
pnpm install
# backend/.env: DATABASE_URL, REDIS_URL, SESSION_SECRET (≥ 32 caracteres), CORS_ORIGIN
# frontend/.env: VITE_API_URL=http://localhost:3333
cd backend && npx prisma migrate deploy && cd ..
pnpm dev          # sobe o Redis local, a API (porta 3333) e o frontend (porta 5173)
```

Variáveis opcionais do backend: `PORT`, `SESSION_IDLE_MINUTES` (padrão 30), `SESSION_ABSOLUTE_HOURS` (padrão 12), `TRUST_PROXY`, `RESEND_API_KEY`, `MAIL_FROM` e `PASSWORD_BREACH_CHECK`.

### Testes

```bash
cd backend
cp .env.test.example .env.test   # use um banco SEPARADO: os dados são apagados
pnpm test
```

Outros scripts da raiz: `pnpm build`, `pnpm lint` e `pnpm typecheck`.
