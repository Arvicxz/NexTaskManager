# Design Document — Projects

## Visão Geral

O módulo de projetos implementa CRUD completo com RBAC, gestão de membros e dados agregados para o dashboard. O backend segue a convenção `schema → service → controller → routes`. O frontend usa TanStack Query para cache e Zustand para o projeto ativo.

---

## Arquitetura Backend

### Estrutura de Módulo

```
apps/api/src/
  modules/
    projects/
      project.schema.ts
      project.service.ts
      project.controller.ts
      project.routes.ts
    users/
      user.schema.ts
      user.service.ts
      user.controller.ts
      user.routes.ts
```

### RBAC por Endpoint

| Endpoint | ADMIN | MANAGER | MEMBER |
|---|---|---|---|
| GET /api/projects | todos os projetos | projetos próprios | projetos como membro |
| POST /api/projects | ✅ | ✅ | ❌ 403 |
| GET /api/projects/:id | ✅ | ✅ | ✅ (se membro) |
| PUT /api/projects/:id | ✅ | ✅ | ❌ 403 |
| DELETE /api/projects/:id | ✅ | ✅ | ❌ 403 |
| GET /api/users | ✅ | ✅ | ✅ |

A verificação de RBAC é feita no service ou controller lendo `req.session.user.role` — nunca parâmetros do cliente.

### Serviço de Projetos (`project.service.ts`)

```typescript
// getProjectsByUser(userId, role): aplica filtro por role
//   ADMIN → prisma.project.findMany()
//   MANAGER → prisma.project.findMany({ where: { ownerId: userId } })
//   MEMBER → prisma.project.findMany({ where: { members: { some: { userId } } } })

// createProject(data, ownerId): 
//   prisma.project.create() + prisma.projectMember.createMany() incluindo o próprio criador

// getProjectById(id): executa Promise.all com:
//   - findUnique(project)
//   - groupBy(tasks, status) → taskCountsByStatus
//   - groupBy(tasks, responsible) → workloadByResponsible  
//   - count(tasks onde dueDate < now && status != done) → overdueCount
//   - findMany(projectMember com include user) → members
//   - findMany(sprint onde projectId) → sprints

// updateProject(id, data):
//   prisma.project.update() + se memberIds: deleteMany + createMany

// deleteProject(id):
//   prisma.project.delete() → cascade cuida do resto
```

### Fat GET — `getProjectById`

```typescript
const [project, taskGroups, workload, overdueCount, members, sprints] = await Promise.all([
  prisma.project.findUniqueOrThrow({ where: { id } }),
  prisma.task.groupBy({ by: ['status'], where: { projectId: id }, _count: { id: true } }),
  prisma.task.groupBy({ by: ['responsible'], where: { projectId: id }, _count: { id: true } }),
  prisma.task.count({ where: { projectId: id, dueDate: { lt: new Date() }, NOT: { status: 'done' } } }),
  prisma.projectMember.findMany({ where: { projectId: id }, include: { user: { select: { id, name, email, role } } } }),
  prisma.sprint.findMany({ where: { projectId: id }, orderBy: { createdAt: 'desc' } }),
])
```

### Sincronização de Membros no PUT

```typescript
// Estratégia: delete-all + create-all em transação
await prisma.$transaction([
  prisma.projectMember.deleteMany({ where: { projectId: id } }),
  prisma.projectMember.createMany({ 
    data: memberIds.map(userId => ({ projectId: id, userId })) 
  }),
])
```

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/projects/
    ProjectModal.tsx       ← modal criar/editar
    ProjectDeleteButton.tsx
  components/layout/
    Sidebar.tsx            ← navegação principal
  store/
    projectStore.ts        ← { activeProjectId, setActiveProjectId }
  hooks/
    useProjects.ts
    useProject.ts          ← busca Fat GET de um projeto específico
```

### projectStore (Zustand)

```typescript
interface ProjectState {
  activeProjectId: string | null
  setActiveProjectId: (id: string | null) => void
}

export const useProjectStore = create<ProjectState>((set) => ({
  activeProjectId: null,
  setActiveProjectId: (id) => set({ activeProjectId: id }),
}))
```

### Hook `useProjects`

```typescript
export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: () => api.get('/api/projects').then(r => r.data),
  })
}
```

### Hook `useProject` (Fat GET)

```typescript
export function useProject(id: string | null) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: () => api.get(`/api/projects/${id}`).then(r => r.data),
    enabled: !!id,
    refetchOnWindowFocus: true,
  })
}
```

### Sidebar

O componente `Sidebar` lê `useProjects()` para listar projetos e `useProjectStore` para destacar o ativo. A navegação inclui links para Dashboard, Kanban, Backlog, Relatórios e (se ADMIN) Usuários. O collapse é controlado por estado local `isCollapsed`.

### ProjectModal

O modal usa `react-hook-form` (ou estado local) com validação Zod client-side. O multi-select de membros busca `GET /api/users` e renderiza como lista de checkboxes ou select múltiplo. Ao submeter, invalida `queryKey: ['projects']`.

### Invalidação após Mutações

Todas as mutações (criar, editar, deletar) chamam:
```typescript
queryClient.invalidateQueries({ queryKey: ['projects'] })
```

Ao deletar o projeto ativo, também reseta `activeProjectId` para `null`.

---

## Fluxo de Seleção de Projeto

```
Sidebar monta
  → useProjects() carrega lista
  → Usuário clica em projeto
    → setActiveProjectId(id)
  → Dashboard, Kanban, Backlog leem activeProjectId
    → useProject(activeProjectId) carrega Fat GET
```

---

## Propriedades de Corretude

**Propriedade 1 — RBAC no GET**
Para um usuário com role MEMBER, a lista retornada deve conter apenas projetos onde ele figura como ProjectMember.

**Propriedade 2 — Criador sempre como membro**
Para todo projeto criado, o ownerId deve estar listado como ProjectMember.

**Propriedade 3 — Membros sincronizados**
Após um PUT com `memberIds`, os únicos ProjectMember do projeto devem ser exatamente os do array enviado.
