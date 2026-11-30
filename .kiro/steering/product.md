# Produto — NexTask Manager

## O que é o NexTask Manager
O NexTask Manager é uma aplicação web de gerenciamento de projetos no estilo Scrum/Kanban. Equipes usam o NexTask Manager para organizar projetos, planejar sprints e acompanhar tarefas em um quadro Kanban.

Documentação detalhada: `docs/README.md` (sistema) e `docs/database/README.md` (banco de dados).

---

## Papéis e Permissões (RBAC)

A fonte da verdade das permissões é `backend/src/authorization/access.ts`. A role vale o que está no banco: a cada requisição a sessão é revalidada contra `User.role`, `sessionVersion` e `disabledAt`.

### ADMIN
- Vê e gerencia todos os projetos do sistema
- Pode criar, editar e deletar qualquer projeto
- Acesso exclusivo à tela de Usuários: alterar role, desativar/reativar, deletar, revogar sessões, atender pedidos de recuperação de senha (gerar link de reset)

### MANAGER
- Pode criar projetos (torna-se dono automaticamente)
- Vê os projetos que possui **e** os projetos em que é membro
- Gerencia (edita, deleta, gere membros e sprints) apenas os projetos de que é dono
- Pode buscar usuários (`GET /api/users/search`) para montar a equipe do projeto

### MEMBER
- Vê apenas os projetos nos quais é membro
- Não pode criar, editar ou deletar projetos, nem gerir sprints
- Pode criar e editar tarefas e comentar nos projetos que acessa; só deleta tarefas que criou
- Acessa Visão Geral, Kanban, Backlog (somente leitura de sprints) e Relatórios; não acessa Usuários
- Todo usuário criado via registro público nasce com papel MEMBER

### Política de contas administrativas
- ADMIN só nasce por promoção feita por outro ADMIN, que confirma a própria senha (auditado)
- Ninguém altera a própria role nem desativa/deleta a si mesmo
- O sistema nunca fica sem ao menos um ADMIN ativo (409)
- Conta de emergência (`isEmergency`) é definida só no banco e é intocável pela API
- Trocar a role de alguém revoga as sessões dele (`sessionVersion++`)
- Preferir desativar (`disabledAt`) a deletar: preserva o histórico

### Convenção de erros de autorização
- **404**: recurso inexistente ou usuário sem vínculo algum com o projeto (não revela existência)
- **403**: usuário acessa o projeto, mas não pode executar a operação

---

## Regras de Negócio Principais

### Projetos
- Um projeto tem um dono (MANAGER ou ADMIN que o criou); o dono é sempre membro
- Membros são definidos pelo dono; criação/atualização do projeto e da lista de membros é transacional
- Deletar um projeto remove em cascata membros, sprints, tarefas e comentários

### Sprints
- Uma sprint pertence a um projeto específico — nunca vaza entre projetos
- Status possíveis: `PLANNED` (planejada), `IN_PROGRESS` (em andamento), `DONE` (concluída)
- Apenas uma sprint pode estar `IN_PROGRESS` por projeto por vez (validado no backend)
- O Kanban exibe as tarefas da sprint `IN_PROGRESS`
- Deletar uma sprint **não** apaga as tarefas: elas voltam ao backlog (`sprintId = NULL`)

### Tarefas
- Uma tarefa pertence a um projeto e opcionalmente a uma sprint
- Status possíveis: `backlog`, `todo`, `doing`, `testing`, `review`, `done`
- O status `backlog` significa que a tarefa ainda não foi associada a uma sprint ativa
- Prioridades: `low`, `medium`, `high`
- O campo `dueDate` é uma data (DateTime) — nunca uma string
- O `createdAt` nunca deve ser sobrescrito após a criação — nem ao mover de status
- Sprint e responsável (`assignedToUserId`) precisam pertencer ao mesmo projeto da tarefa
- Uma tarefa não pode mudar de projeto (`projectId` divergente → 400)
- Deletar: ADMIN, dono do projeto ou criador da tarefa
- Tarefas com `dueDate` no passado e status diferente de `done` são consideradas atrasadas

### Kanban
- O board tem 5 colunas: **A Fazer** (todo), **Fazendo** (doing), **Testando** (testing), **Revisão** (review), **Concluído** (done)
- Arrastar um card entre colunas atualiza o status da tarefa via API imediatamente
- Deletar um card via UI deve sempre chamar `DELETE /api/tasks/:id` — nunca apenas remover do DOM

### Comentários
- Comentários são persistidos no banco de dados — nunca no localStorage
- Um comentário pertence a uma tarefa e a um usuário (autor)
- Comentários são exibidos no modal de detalhe da tarefa, em ordem cronológica

### Visão Geral (Dashboard)
- Alimentado pelo endpoint `GET /api/projects/:id`, que retorna dados agregados
- Métricas: contagem de tarefas por status, carga por responsável, tarefas atrasadas, ritmo da sprint e itens que pedem atenção
- Atualiza automaticamente via TanStack Query ao voltar para a aba

### Relatórios
- Exibe todas as tarefas do projeto ativo com filtros por status e responsável
- Exportação para PDF usa a janela de impressão do browser
- Exportação para CSV usa encoding UTF-8 com BOM (para abrir corretamente no Excel)

### Auditoria
- Eventos de segurança (login, logout, troca de role, desativação, CRUD de projeto, reset/troca de senha, anomalias de sessão) são gravados em `AuditLog`
- Append-only, sem FKs (sobrevive a exclusões); nunca grava senha, token ou email em claro

---

## Fluxo de Autenticação
1. Usuário acessa a aplicação → frontend verifica sessão via `GET /api/auth/me`
2. Se sem sessão → redireciona para `/login`
3. Login bem-sucedido → novo ID de sessão no Redis (anti session fixation), cookie HttpOnly enviado ao browser
4. Todas as requests subsequentes enviam o cookie automaticamente
5. Sessão expira por inatividade (padrão 30 min) e por tempo absoluto (padrão 12 h); User-Agent divergente revoga a sessão
6. Logout → sessão destruída no Redis; `logout-all` invalida todas as sessões do usuário
7. Sessão expirada/revogada → próxima request retorna 401 → frontend redireciona para `/login`
8. Recuperação de senha: o usuário pede em `/forgot-password`; o pedido fica para um ADMIN, que gera um link (token de uso único, 30 min, guardado só como hash); o email é enviado se houver provedor configurado (Resend)
9. Endpoints sensíveis (registro, logout, reset, troca de senha) têm rate limit

---

## Telas da Aplicação
- `/login`, `/register`, `/forgot-password`, `/reset-password` — páginas públicas
- `/` — app principal (protegido):
  - **Visão Geral** (`/`) — métricas e alertas do projeto
  - **Quadro Kanban** (`/kanban`) — board com drag-and-drop
  - **Backlog & Sprints** (`/backlog`) — planejamento; gestão de sprints só para ADMIN/MANAGER
  - **Relatórios** (`/reports`) — tabela filtrável com exportação
  - **Usuários** (`/users`) — gerenciamento de usuários (ADMIN apenas)
