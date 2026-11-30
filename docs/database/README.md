# Banco de Dados — NexTask Manager

- **Engine:** PostgreSQL (hospedado no Supabase)
- **ORM:** Prisma 6. A fonte da verdade é [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma)
- **Migrations:** [`backend/prisma/migrations/`](../../backend/prisma/migrations/)
- **Conexão:** variável `DATABASE_URL`. Os testes usam `TEST_DATABASE_URL`, que deve apontar para um banco separado.
- **Sessões:** ficam no **Redis**, não no PostgreSQL (veja [Sessões](#sessões-redis)).

Todas as chaves primárias são UUID (`TEXT`). As datas são `TIMESTAMP(3)`.

## Diagrama

```mermaid
erDiagram
    User ||--o{ Project : "é dono (ownerId)"
    User ||--o{ ProjectMember : "participa"
    Project ||--o{ ProjectMember : "tem membros"
    Project ||--o{ Sprint : "tem"
    Project ||--o{ Task : "tem"
    Sprint ||--o{ Task : "agrupa"
    User ||--o{ Sprint : "criou"
    User ||--o{ Task : "criou / responsável / atualizou"
    Task ||--o{ Comment : "tem"
    User ||--o{ Comment : "escreveu"
    User ||--o{ PasswordResetToken : "tem"
    User ||--o| PasswordResetRequest : "pediu"
    AuditLog }o..o{ User : "referência sem FK"
```

## Enums

| Enum | Valores |
|---|---|
| `Role` | `ADMIN`, `MANAGER`, `MEMBER` |
| `SprintStatus` | `PLANNED`, `IN_PROGRESS`, `DONE` |
| `TaskStatus` | `backlog`, `todo`, `doing`, `testing`, `review`, `done` |
| `TaskPriority` | `low`, `medium`, `high` |

## Tabelas

### User
Contas do sistema.

| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| name | text | |
| email | text | **único** |
| password | text | hash bcrypt (12 rounds), nunca em texto puro |
| role | Role | padrão `MEMBER` |
| sessionVersion | int | padrão 0. Ao ser incrementado, invalida todas as sessões do usuário (troca de papel, logout global, reset de senha) |
| avatarUrl | text? | |
| createdAt | timestamp | padrão now() |
| disabledAt | timestamp? | conta desativada: bloqueia o login e preserva o histórico |
| isEmergency | bool | padrão false. Conta *break-glass*, definida só direto no banco; a API não a altera, desativa nem apaga |

### Project
| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| name | text | |
| description | text? | |
| ownerId | uuid | FK → User (**RESTRICT**) · índice |
| createdAt / updatedAt | timestamp | `updatedAt` é automático |

### ProjectMember
Relação N:N entre projetos e usuários. O dono sempre é incluído como membro.

| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| projectId | uuid | FK → Project (**CASCADE**) |
| userId | uuid | FK → User (**CASCADE**) |
| joinedAt | timestamp | |

Unicidade em `(projectId, userId)`. Índices em `projectId` e em `userId`.

### Sprint
| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| name | text | |
| startDate / endDate | timestamp? | |
| status | SprintStatus | padrão `PLANNED`. Só **uma** sprint `IN_PROGRESS` por projeto (regra validada no backend) |
| createdAt | timestamp | |
| projectId | uuid? | FK → Project (**CASCADE**). É nulo só em sprints legadas |
| userId | uuid | criador, FK → User (**RESTRICT**) |

### Task
| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| title | text | |
| description | text? | |
| status | TaskStatus | padrão `backlog` |
| priority | TaskPriority | padrão `medium` |
| responsible | text? | campo legado em texto livre |
| progress | int | padrão 0 |
| dueDate | timestamp? | tarefa vencida e com status ≠ `done` conta como **atrasada** |
| inSprint / completedInSprint | bool | padrão false |
| createdAt | timestamp | nunca é sobrescrito |
| updatedAt | timestamp | automático |
| projectId | uuid | FK → Project (**CASCADE**) |
| sprintId | uuid? | FK → Sprint (**SET NULL**: excluir a sprint devolve a tarefa ao backlog) |
| userId | uuid | criador, FK → User (**RESTRICT**) |
| assignedToUserId | uuid? | responsável, FK → User (**SET NULL**). Precisa ser membro ou dono do projeto |
| updatedByUserId | uuid? | FK → User (**SET NULL**) |

Índices: `projectId`, `sprintId`, `userId`, `assignedToUserId`, `(projectId, status, createdAt)`, `(projectId, sprintId, status)` e `(projectId, dueDate)`.

### Comment
| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| text | text | |
| createdAt | timestamp | |
| taskId | uuid | FK → Task (**CASCADE**) · índice |
| userId | uuid | autor, FK → User (**RESTRICT**) |

### PasswordResetRequest
Pedido de "esqueci a senha" que um ADMIN atende. Há no máximo um por usuário.

| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| userId | uuid | **único**, FK → User (**CASCADE**) |
| createdAt | timestamp | |

### PasswordResetToken
Token de redefinição de senha. A tabela guarda **só o hash**; o token em claro existe apenas no link enviado.

| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| userId | uuid | FK → User (**CASCADE**) · índice |
| tokenHash | text | **único** |
| expiresAt | timestamp | o token vale **30 minutos** |
| usedAt | timestamp? | uso único |
| createdAt | timestamp | |

### AuditLog
Trilha de auditoria de segurança, **apenas de inclusão**. **Não tem FKs de propósito**: os registros sobrevivem à exclusão de usuários e projetos. Nunca guarda senha, token ou email em claro; as chaves sensíveis do `metadata` são removidas antes da gravação.

| Coluna | Tipo | Regras |
|---|---|---|
| id | uuid | PK |
| createdAt | timestamp | |
| action | text | `LOGIN`, `LOGOUT`, `LOGOUT_ALL`, `SESSIONS_REVOKED`, `SESSION_EXPIRED`, `SESSION_SUSPECTED_THEFT`, `SESSION_IP_CHANGE`, `ROLE_CHANGE`, `USER_DELETE`, `USER_DISABLE`, `USER_ENABLE`, `PROJECT_CREATE`, `PROJECT_UPDATE`, `PROJECT_DELETE`, `PROJECT_MEMBERS_CHANGE`, `PASSWORD_RESET_LINK`, `PASSWORD_RESET`, `PASSWORD_CHANGE` |
| outcome | text | `SUCCESS`, `FAILURE` ou `DENIED` |
| actorUserId / actorRole | text? | quem executou a ação |
| targetUserId | text? | usuário afetado |
| projectId | text? | projeto envolvido |
| requestId | text | liga o registro aos logs da requisição (`x-request-id`) |
| ip | text? | |
| identityHash | text? | hash do email em tentativas sem usuário identificado (ex.: login falho) |
| metadata | jsonb? | já sanitizado |

Índices: `createdAt`, `(actorUserId, createdAt)`, `(targetUserId, createdAt)`, `(projectId, createdAt)`, `(action, createdAt)` e `requestId`.

## Regras de exclusão (FKs)

| Ao excluir… | Efeito |
|---|---|
| **Project** | Apaga em cascata membros, sprints e tarefas, e os comentários dessas tarefas |
| **Sprint** | As tarefas voltam ao backlog (`sprintId = NULL`) |
| **Task** | Apaga os comentários |
| **User** | Apaga os vínculos de membro, os tokens e o pedido de reset. É **bloqueado** (RESTRICT) se o usuário for dono de projeto, criador de sprint ou tarefa, ou autor de comentário. Por isso o caminho normal é **desativar** (`disabledAt`) |

## Permissões e autorização

A autorização é aplicada na aplicação, em [`backend/src/authorization/access.ts`](../../backend/src/authorization/access.ts), e sempre **como filtro dentro da própria consulta** (nunca "buscar por id e decidir depois"). O papel vale o que está no banco: a cada requisição, a sessão é revalidada contra `User.role`, `sessionVersion` e `disabledAt`.

| Operação | ADMIN | MANAGER | MEMBER |
|---|---|---|---|
| Ver projeto | todos | dono ou membro | membro |
| Criar projeto | ✔ | ✔ (vira dono) | ✘ |
| Editar ou excluir projeto, gerir membros e sprints | ✔ | só se for o dono | ✘ |
| Criar, ler e editar tarefas; comentar | ✔ | projetos a que tem acesso | projetos a que tem acesso |
| Excluir tarefa | ✔ | dono do projeto ou criador da tarefa | criador da tarefa |
| Buscar usuários (`/users/search`) | ✔ | ✔ | ✘ |
| Gerenciar usuários | ✔ | ✘ | ✘ |

Convenção das respostas: **404** quando o recurso não existe ou o usuário não tem vínculo nenhum com o projeto (assim não se revela a existência de dados alheios); **403** quando o usuário tem acesso ao projeto, mas não à operação pedida.

Integridade dos vínculos:
- a sprint e o responsável de uma tarefa precisam pertencer ao **mesmo projeto** da tarefa;
- um recurso não pode trocar de `projectId`;
- todos os membros informados precisam existir.

Política de contas administrativas ([`security/admin-policy.ts`](../../backend/src/security/admin-policy.ts)):
- o cadastro sempre cria `MEMBER`;
- a promoção a ADMIN exige a senha do ADMIN que promove e fica auditada;
- ninguém altera o próprio papel nem se desativa ou exclui;
- o sistema nunca fica sem **pelo menos um ADMIN ativo** (a API responde 409);
- uma conta `isEmergency` não pode ser alterada pela API;
- mudar o papel de alguém incrementa `sessionVersion`, o que derruba as sessões dessa pessoa.

> **Sobre permissões no banco:** o PostgreSQL não usa Row Level Security nem papéis por usuário da aplicação. A API acessa o banco com um único usuário de conexão (`DATABASE_URL`), e todo o controle de acesso é feito na camada da aplicação, conforme descrito acima. Por isso, quem tiver acesso direto ao banco tem acesso total aos dados.

## Principais consultas

| Uso | Consulta (Prisma) |
|---|---|
| Listar projetos | `project.findMany` com o filtro `projectReadWhere(user)` (ADMIN: sem filtro; demais: `ownerId = user` OU é membro), ordenado por `createdAt desc`, com contagem de tarefas e membros |
| Dashboard (`GET /projects/:id`) | 5 consultas em paralelo: `task.groupBy(status)` (contagem por status) · tarefas com responsável (carga por pessoa) · `task.count(dueDate < agora AND status ≠ done)` (atrasadas) · membros · sprints |
| Criar ou atualizar projeto | **Transação**: valida os membros, grava o projeto e recria a lista de `ProjectMember` (o dono sempre entra) |
| Editar ou excluir projeto | `updateMany` / `deleteMany` com o filtro `projectManageWhere(user)`: sem permissão, nada é alterado |
| Listar tarefas | `task.findMany` filtrado por `projectId` e, opcionalmente, por `sprintId` e `status`, paginado (padrão 50), ordenado por `createdAt desc`, com responsável e criador. O `task.count` usa o mesmo filtro |
| Comentários | `comment.findMany(taskId)` ordenado por `createdAt asc`, com o autor |
| Sprint em andamento | antes de marcar `IN_PROGRESS`, verifica se já existe outra sprint `IN_PROGRESS` no projeto |
| Buscar usuários | `user.findMany` com busca por `name`/`email` sem diferenciar maiúsculas, excluindo contas desativadas e `isEmergency`; devolve só id, nome e email |
| Validar token de reset | `passwordResetToken` com `tokenHash = hash(token) AND usedAt IS NULL AND expiresAt > agora` |
| Proteção do último ADMIN | `user.count(role = ADMIN AND disabledAt IS NULL AND id ≠ alvo)` |

As listas gerais (usuários, comentários, projetos, sprints e pedidos de reset) são paginadas, com no máximo **200** itens por página (`MAX_TAKE`).

## Sessões (Redis)

As sessões não ficam no PostgreSQL. O Redis guarda `{ id, name, email, role }`, `sessionVersion`, `createdAt`, `lastSeen`, o hash do User-Agent e o IP.

- Expira por inatividade (padrão 30 min) e por tempo absoluto (padrão 12 h).
- O ID da sessão é regenerado no login.
- Se o User-Agent divergir, a sessão é revogada e o evento vai para a auditoria.

## Histórico de migrations

| Migration | Mudança |
|---|---|
| `20260912011245_init` | Cria User, Project, ProjectMember, Sprint, Task e Comment, com os enums |
| `20261117000000_session_version` | `User.sessionVersion` |
| `20261117010000_password_reset_token` | Tabela PasswordResetToken |
| `20261117020000_password_reset_request` | Tabela PasswordResetRequest |
| `20261117030000_audit_log` | Tabela AuditLog e índices |
| `20261117040000_admin_policy` | `User.disabledAt` e `User.isEmergency` |

Comandos (na pasta `backend/`): `npx prisma migrate dev` (desenvolvimento), `npx prisma migrate deploy` (produção) e `npx prisma studio` (inspecionar os dados).
