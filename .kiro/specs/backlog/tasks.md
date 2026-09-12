# Plano de Implementação: Backlog

## Visão Geral

Implementação da página de Backlog com visualização e CRUD de sprints e tarefas. A ação crítica é "Iniciar Sprint" que sincroniza automaticamente o Kanban via TanStack Query `invalidateQueries`. Os endpoints de sprints e tarefas já foram criados na spec kanban.

## Tarefas

- [ ] 1. Implementar hook de backlog (Frontend)
  - [ ] 1.1 Criar `apps/web/src/hooks/useBacklog.ts` combinando queries de sprints e tarefas
    - Query 1: `['sprints', projectId]` → `GET /api/sprints?projectId=`
    - Query 2: `['tasks', 'backlog', projectId]` → `GET /api/tasks?projectId=&take=500`
    - Agrupar tasks por `sprintId` client-side via `useMemo`
    - Retornar `{ sprints, tasksBySprintId, isLoading }`
    - _Requisitos: 1.1, 1.2, 1.3_

- [ ] 2. Implementar componente SprintCard
  - [ ] 2.1 Criar `apps/web/src/features/backlog/SprintCard.tsx` com header e lista de tarefas
    - Header: nome, período (startDate - endDate formatados), badge de status, contagem de tarefas
    - Body expansível/colapsável: padrão expanded=true se IN_PROGRESS, collapsed se DONE
    - Botões de ação: Editar, Deletar (ambos com RBAC), Iniciar Sprint (só se PLANNED)
    - Botão "Nova Tarefa" no rodapé do body expandido
    - _Requisitos: 3.1, 4.1, 5.1, 5.5, 10.1, 10.2, 10.3_

- [ ] 3. Implementar componente TaskRow
  - [ ] 3.1 Criar `apps/web/src/features/backlog/TaskRow.tsx` com linha de tarefa
    - Exibe: título, badge de prioridade (colorido por nível), responsável, dueDate formatada
    - Indicador de atraso quando `dueDate < today && status !== 'done'`
    - Botões Editar / Deletar visíveis em hover
    - _Requisitos: 9.1, 9.2, 9.3_

- [ ] 4. Implementar modais de sprint
  - [ ] 4.1 Criar `apps/web/src/features/backlog/SprintFormModal.tsx` para criar e editar sprints
    - Campos: nome (obrigatório), startDate (opcional), endDate (opcional)
    - Modo criar: POST /api/sprints
    - Modo editar: PUT /api/sprints/:id
    - Após sucesso: `invalidateQueries(['sprints', projectId])`
    - _Requisitos: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3_

  - [ ] 4.2 Criar `apps/web/src/features/backlog/SprintDeleteModal.tsx` com aviso de tarefas
    - Exibe nome da sprint e contagem de tarefas vinculadas
    - Aviso: "X tarefas serão desassociadas da sprint"
    - DELETE /api/sprints/:id após confirmação
    - Após sucesso: `invalidateQueries(['sprints', ...])` + `invalidateQueries(['tasks', 'backlog', ...])`
    - _Requisitos: 4.2, 4.3, 4.4_

- [ ] 5. Implementar ação "Iniciar Sprint"
  - [ ] 5.1 Implementar handler `handleStartSprint` no `SprintCard.tsx`
    - PUT /api/sprints/:id `{ status: 'IN_PROGRESS' }`
    - Ao receber 409: exibir mensagem de erro "Já existe uma sprint em andamento"
    - Após sucesso: invalidar queries de sprints, kanban e projeto para sincronização automática
      - `invalidateQueries(['sprints', projectId])`
      - `invalidateQueries(['project', projectId])`
      - `invalidateQueries(['kanban', projectId])`
    - _Requisitos: 5.2, 5.3, 5.4_

- [ ] 6. Implementar CRUD de tarefas no Backlog
  - [ ] 6.1 Reutilizar `TaskModal` do Kanban no contexto do Backlog para criar tarefas
    - Ao criar via Backlog: definir `sprintId` da sprint correspondente (ou null para seção Backlog)
    - Status inicial: `backlog`
    - POST /api/tasks
    - Após sucesso: `invalidateQueries(['tasks', 'backlog', projectId])`
    - _Requisitos: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ] 6.2 Implementar delete de tarefa no TaskRow
    - Modal de confirmação
    - DELETE /api/tasks/:id
    - Após sucesso: `invalidateQueries(['tasks', 'backlog', projectId])`
    - _Requisitos: 8.1, 8.2, 8.3_

- [ ] 7. Implementar BacklogPage
  - [ ] 7.1 Criar `apps/web/src/features/backlog/BacklogPage.tsx` orquestrando todos os componentes
    - Lê `activeProjectId` do projectStore
    - Usa `useBacklog(activeProjectId)`
    - Renderiza: seção Backlog (sem sprint) + lista de SprintCards
    - Botão "Nova Sprint" com RBAC (visível apenas para ADMIN/MANAGER)
    - Estado vazio quando projeto não selecionado
    - _Requisitos: 1.1, 1.2, 1.3, 1.4, 2.5_

- [ ] 8. Checkpoint final — Verificar fluxo completo do Backlog
  - Garantir que todos os testes passem, especialmente a sincronização Backlog ↔ Kanban.
  - Perguntar ao usuário se houver dúvidas.

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- Esta spec depende dos endpoints criados na spec kanban (sprints e tasks)
- A sincronização Backlog → Kanban via `invalidateQueries` é o fluxo mais importante

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["4.1", "4.2"] },
    { "id": 3, "tasks": ["5.1", "6.1", "6.2"] },
    { "id": 4, "tasks": ["7.1"] }
  ]
}
```
