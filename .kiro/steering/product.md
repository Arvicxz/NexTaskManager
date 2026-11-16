# Produto — NexTask Manager

## O que é o NexTask Manager
O NexTask Manager é uma aplicação web de gerenciamento de projetos no estilo Scrum/Kanban. Equipes usam o NexTask Manager para organizar projetos, planejar sprints e acompanhar tarefas em um quadro Kanban.

---

## Papéis e Permissões (RBAC)

### ADMIN
- Vê e gerencia todos os projetos do sistema
- Pode criar, editar e deletar qualquer projeto
- Acesso à tela de gerenciamento de usuários (listar e deletar usuários)
- Acesso a todas as views: Kanban, Dashboard, Backlog, Relatórios, Usuários

### MANAGER
- Pode criar projetos (torna-se dono automaticamente)
- Vê apenas os projetos que criou
- Pode editar e deletar os seus projetos
- Pode adicionar e remover membros dos seus projetos
- Acesso a todas as views exceto Usuários

### MEMBER
- Vê apenas os projetos nos quais foi adicionado como membro
- Não pode criar, editar ou deletar projetos
- Pode criar, editar e deletar tarefas dentro dos projetos que acessa
- Acesso apenas ao Kanban — não tem acesso a Dashboard, Backlog, Relatórios ou Usuários
- Todo usuário criado via registro público nasce com papel MEMBER

---

## Regras de Negócio Principais

### Projetos
- Um projeto tem um dono (MANAGER ou ADMIN que o criou)
- Um projeto pode ter múltiplos membros adicionados pelo dono
- Deletar um projeto remove em cascata todas as sprints e tarefas associadas (Prisma cascade)

### Sprints
- Uma sprint pertence a um projeto específico — nunca vaza entre projetos
- Status possíveis: `PLANNED` (planejada), `IN_PROGRESS` (em andamento), `DONE` (concluída)
- Apenas uma sprint pode estar `IN_PROGRESS` por projeto por vez (regra de negócio — validar no backend)
- O Kanban exibe apenas tarefas de sprints com status `IN_PROGRESS`
- Deletar uma sprint remove em cascata as tarefas associadas

### Tarefas
- Uma tarefa pertence a um projeto e opcionalmente a uma sprint
- Status possíveis: `backlog`, `todo`, `doing`, `testing`, `review`, `done`
- O status `backlog` significa que a tarefa ainda não foi associada a uma sprint ativa
- Prioridades: `low`, `medium`, `high`
- O campo `dueDate` é uma data (DateTime) — nunca uma string
- O `createdAt` nunca deve ser sobrescrito após a criação — nem ao mover de status
- Uma tarefa pode ter um responsável (`assignedToUserId`) que deve ser membro do projeto
- Tarefas com `dueDate` no passado e status diferente de `done` são consideradas atrasadas

### Kanban
- O board tem 5 colunas: **A Fazer** (todo), **Fazendo** (doing), **Testando** (testing), **Revisão** (review), **Concluído** (done)
- Arrastar um card entre colunas atualiza o status da tarefa via API imediatamente
- Deletar um card via UI deve sempre chamar `DELETE /api/tasks/:id` — nunca apenas remover do DOM

### Comentários
- Comentários são persistidos no banco de dados — nunca no localStorage
- Um comentário pertence a uma tarefa e a um usuário (autor)
- Comentários são exibidos no modal de detalhe da tarefa, em ordem cronológica

### Dashboard
- O dashboard é alimentado pelo endpoint `GET /api/projects/:id` que retorna dados agregados
- Métricas exibidas: contagem de tarefas por status, progresso geral (%), workload por membro, tarefas atrasadas, tarefas de alta prioridade
- Atualiza automaticamente via TanStack Query ao voltar para a aba

### Relatórios
- Exibe todas as tarefas do projeto ativo com filtros por status e responsável
- Exportação para PDF usa a janela de impressão do browser
- Exportação para CSV usa encoding UTF-8 com BOM (para abrir corretamente no Excel)

---

## Fluxo de Autenticação
1. Usuário acessa a aplicação → frontend verifica sessão via `GET /api/auth/me`
2. Se sem sessão → redireciona para `/login`
3. Login bem-sucedido → sessão criada no Redis, cookie HttpOnly enviado ao browser
4. Todas as requests subsequentes enviam o cookie automaticamente
5. Logout → sessão destruída no Redis, cookie removido, redirecionamento para `/login`
6. Se a sessão expirar → próxima request retorna 401 → frontend redireciona para `/login`

---

## Telas da Aplicação
- `/login` — página pública de login
- `/register` — página pública de cadastro
- `/` — app principal (protegido):
  - **Kanban** — board com drag-and-drop (view padrão ao selecionar projeto)
  - **Dashboard** — métricas e alertas do projeto (MANAGER e ADMIN)
  - **Backlog** — gerenciamento de sprints e tarefas (MANAGER e ADMIN)
  - **Relatórios** — tabela filtrável com exportação (MANAGER e ADMIN)
  - **Usuários** — gerenciamento de usuários (ADMIN apenas)
