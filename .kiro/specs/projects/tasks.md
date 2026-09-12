# Plano de Implementação: Projects

## Visão Geral

Implementação do módulo de projetos: CRUD backend com RBAC, Fat GET com dados agregados, gestão de membros, e frontend com sidebar, store Zustand e modal de projeto.

## Tarefas

- [ ] 1. Implementar módulo de projetos (Backend)
  - [ ] 1.1 Criar `apps/api/src/modules/projects/project.schema.ts` com schemas Zod para input
    - `CreateProjectSchema`: name (min 1), description?, memberIds (array de uuid)
    - `UpdateProjectSchema`: todos os campos opcionais
    - _Requisitos: 2.1, 4.1_

  - [ ] 1.2 Criar `apps/api/src/modules/projects/project.service.ts` com todas as funções de negócio
    - `getProjectsByUser(userId, role)`: lógica RBAC para ADMIN/MANAGER/MEMBER
    - `createProject(data, ownerId)`: cria projeto + ProjectMember records incluindo criador
    - `getProjectById(id)`: Fat GET com Promise.all (projeto, taskCountsByStatus, workload, overdueCount, members, sprints)
    - `updateProject(id, data)`: atualiza + sincroniza membros (deleteMany + createMany em transação)
    - `deleteProject(id)`: deleta, cascade cuida do resto
    - _Requisitos: 1.2, 1.3, 1.4, 2.3, 3.2, 3.3, 4.3, 5.3_

  - [ ] 1.3 Criar `apps/api/src/modules/projects/project.controller.ts` com handlers HTTP
    - `listProjects`: lê role de `req.session.user.role`, chama service com userId e role
    - `createProject`: verifica MEMBER → 403, chama service
    - `getProject`: chama getProjectById, retorna 404 se não encontrado
    - `updateProject`: verifica MEMBER → 403, chama service
    - `deleteProject`: verifica MEMBER → 403, chama service, retorna 204
    - _Requisitos: 1.1, 1.5, 2.2, 3.4, 4.2, 5.2, 5.4_

  - [ ] 1.4 Criar `apps/api/src/modules/projects/project.routes.ts` registrando os 5 endpoints
    - GET /api/projects
    - POST /api/projects
    - GET /api/projects/:id
    - PUT /api/projects/:id
    - DELETE /api/projects/:id
    - _Requisitos: 1.1, 2.1, 3.1, 4.1, 5.1_

- [ ] 2. Implementar módulo de usuários (Backend)
  - [ ] 2.1 Criar `apps/api/src/modules/users/user.service.ts` com `getAllUsers`
    - Retorna `{ id, name, email, role }` de todos os usuários (sem password)
    - _Requisitos: 6.1, 6.3_

  - [ ] 2.2 Criar `apps/api/src/modules/users/user.controller.ts` com handler `listAllUsers`
    - Requer autenticação (já garantido pelo hook global)
    - _Requisitos: 6.2_

  - [ ] 2.3 Criar `apps/api/src/modules/users/user.routes.ts` registrando `GET /api/users`
    - _Requisitos: 6.1_

  - [ ] 2.4 Registrar `projectRoutes` e `userRoutes` no `app.ts`
    - projectRoutes com prefix `/api/projects`
    - userRoutes com prefix `/api/users`
    - _Requisitos: 1.1, 6.1_

- [ ] 3. Checkpoint backend — Verificar endpoints de projetos
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

- [ ] 4. Implementar store e hooks de projetos (Frontend)
  - [ ] 4.1 Criar `apps/web/src/store/projectStore.ts` com Zustand store `{ activeProjectId, setActiveProjectId }`
    - _Requisitos: 7.3, 7.4_

  - [ ] 4.2 Criar `apps/web/src/hooks/useProjects.ts` com TanStack Query buscando `GET /api/projects`
    - `queryKey: ['projects']`, retornar `{ projects, isLoading, error }`
    - _Requisitos: 8.1, 8.2_

  - [ ] 4.3 Criar `apps/web/src/hooks/useProject.ts` com TanStack Query buscando `GET /api/projects/:id` (Fat GET)
    - `queryKey: ['project', id]`, `enabled: !!id`, `refetchOnWindowFocus: true`
    - _Requisitos: 3.1_

- [ ] 5. Implementar Sidebar
  - [ ] 5.1 Criar `apps/web/src/components/layout/Sidebar.tsx` com lista de projetos e navegação
    - Lê `useProjects()` para lista de projetos
    - Lê `useProjectStore` para destacar projeto ativo
    - Ao clicar em projeto: `setActiveProjectId(id)`
    - Links de navegação: Dashboard, Kanban, Backlog, Relatórios, (Usuários se ADMIN)
    - Toggle de collapse com estado local `isCollapsed`
    - Estado vazio quando lista vazia
    - Skeleton durante loading
    - _Requisitos: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 10.1, 10.2, 11.1_

- [ ] 6. Implementar ProjectModal e CRUD de projetos (Frontend)
  - [ ] 6.1 Criar `apps/web/src/features/projects/ProjectModal.tsx` para criar e editar projetos
    - Campos: nome (obrigatório), descrição (opcional), multi-select de membros
    - Multi-select busca `GET /api/users` para listar usuários disponíveis
    - Modo criar: POST /api/projects
    - Modo editar: PUT /api/projects/:id, pré-popula campos com dados existentes
    - Após sucesso: fechar modal + `invalidateQueries(['projects'])`
    - Validação Zod client-side com erros inline
    - _Requisitos: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ] 6.2 Implementar botão de delete de projeto com confirmação
    - Exibir apenas para ADMIN e MANAGER
    - Modal de confirmação antes de chamar `DELETE /api/projects/:id`
    - Após sucesso: `invalidateQueries(['projects'])` + `setActiveProjectId(null)` se deletou o ativo
    - _Requisitos: 5.1, 10.1_

- [ ] 7. Implementar estado vazio e RBAC no frontend
  - [ ] 7.1 Criar componente de estado vazio para quando nenhum projeto estiver selecionado
    - Mensagem: "Selecione um projeto na barra lateral para começar"
    - _Requisitos: 11.2_

- [ ] 8. Checkpoint final — Verificar fluxo completo de projetos
  - Garantir que todos os testes passem. Perguntar ao usuário se houver dúvidas.

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- A sincronização de membros no PUT usa delete-all + create-all em transação Prisma

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["1.3", "2.2"] },
    { "id": 3, "tasks": ["1.4", "2.3"] },
    { "id": 4, "tasks": ["2.4", "4.1", "4.2", "4.3"] },
    { "id": 5, "tasks": ["5.1"] },
    { "id": 6, "tasks": ["6.1", "6.2", "7.1"] }
  ]
}
```
