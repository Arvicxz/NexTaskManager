# Design Document — Comments e Users

## Visão Geral

O módulo de comentários corrige o bug do projeto original onde comentários eram persistidos no localStorage. Agora são persistidos no banco via endpoint REST. O módulo de usuários é uma página administrativa para ADMINs gerenciarem contas.

---

## Arquitetura Backend

### Estrutura de Módulos

```
apps/api/src/
  modules/
    comments/
      comment.schema.ts
      comment.service.ts
      comment.controller.ts
      comment.routes.ts      ← registrado sob /api/tasks/:id/comments
    users/
      user.schema.ts         ← já existe, apenas adicionar rota DELETE
      user.service.ts
      user.controller.ts
      user.routes.ts
```

### Schemas de Comentário

```typescript
// comment.schema.ts
export const CreateCommentSchema = z.object({
  text: z.string().min(1).max(2000),
})
// userId NÃO está no schema — vem de req.session.user.id
```

### Serviço de Comentários

```typescript
// comment.service.ts
async function getCommentsByTask(taskId: string) {
  // Verifica se tarefa existe, retorna 404 se não
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw new NotFoundError('Tarefa não encontrada')
  
  return prisma.comment.findMany({
    where: { taskId },
    orderBy: { createdAt: 'asc' },
    include: {
      author: { select: { id: true, name: true, avatarUrl: true } }
    },
  })
}

async function createComment(taskId: string, text: string, userId: string) {
  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) throw new NotFoundError('Tarefa não encontrada')
  
  return prisma.comment.create({
    data: { taskId, text, userId },
    include: {
      author: { select: { id: true, name: true, avatarUrl: true } }
    },
  })
}
```

### Rota de Comentários

```
GET  /api/tasks/:id/comments  → listar comentários da tarefa
POST /api/tasks/:id/comments  → criar comentário (userId = req.session.user.id)
```

### RBAC para Usuários

```typescript
// user.controller.ts — listUsers e deleteUser
async function listUsers(req, reply) {
  if (req.session.user.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  return userService.listUsers()
}

async function deleteUser(req, reply) {
  if (req.session.user.role !== 'ADMIN') {
    return reply.status(403).send({ message: 'Acesso negado' })
  }
  if (req.params.id === req.session.user.id) {
    return reply.status(400).send({ message: 'Você não pode deletar sua própria conta' })
  }
  await userService.deleteUser(req.params.id)
  return reply.status(204).send()
}
```

---

## Arquitetura Frontend

### Estrutura de Arquivos

```
apps/web/src/
  features/comments/
    CommentSection.tsx
  features/users/
    UsersPage.tsx
    UserDeleteModal.tsx
  hooks/
    useComments.ts
    useUsers.ts
```

### CommentSection

```typescript
// Dentro do TaskModal, renderizado quando task.id existe (modo edição)
// Props: taskId: string

export function CommentSection({ taskId }: { taskId: string }) {
  const { comments, isLoading } = useComments(taskId)
  const [text, setText] = useState('')
  const queryClient = useQueryClient()

  async function handleSubmit() {
    await api.post(`/api/tasks/${taskId}/comments`, { text })
    setText('')
    queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
  }

  return (
    <div>
      {isLoading ? <Spinner /> : comments.map(c => <CommentItem key={c.id} comment={c} />)}
      <textarea value={text} onChange={e => setText(e.target.value)} />
      <button onClick={handleSubmit} disabled={!text.trim()}>Comentar</button>
    </div>
  )
}
```

### CommentItem

```typescript
// Exibe: avatar/inicial do nome, nome do autor, data formatada (ex: "há 2 dias"), texto
```

### Hook `useComments`

```typescript
export function useComments(taskId: string | null) {
  return useQuery({
    queryKey: ['comments', taskId],
    queryFn: () => api.get(`/api/tasks/${taskId}/comments`).then(r => r.data),
    enabled: !!taskId,
  })
}
```

### UsersPage

```typescript
// Protegida por role ADMIN (verificação no componente + backend)
// Tabela com colunas: ID (truncado), Nome, Email, Role (badge), Data de Criação
// Botão de delete em cada linha → abre UserDeleteModal

export function UsersPage() {
  const { user } = useAuthStore()
  if (user?.role !== 'ADMIN') return <Navigate to="/" />
  
  const { data: users, isLoading } = useQuery({
    queryKey: ['users', 'admin'],
    queryFn: () => api.get('/api/users').then(r => r.data),
  })
  // ...
}
```

### UserDeleteModal

```typescript
// Props: userId, userName, onConfirm, onCancel
// Exibe: "Tem certeza que deseja deletar {userName}? Esta ação não pode ser desfeita."
// Botões: Cancelar / Deletar (vermelho)
```

### Badges de Role

```typescript
const ROLE_BADGES: Record<Role, { label: string; color: string }> = {
  ADMIN: { label: 'Admin', color: 'bg-red-100 text-red-700' },
  MANAGER: { label: 'Gerente', color: 'bg-purple-100 text-purple-700' },
  MEMBER: { label: 'Membro', color: 'bg-gray-100 text-gray-700' },
}
```

### Navegação — Esconder para não-Admins

```typescript
// Sidebar.tsx
const { user } = useAuthStore()
// ...
{user?.role === 'ADMIN' && (
  <NavLink to="/users">Usuários</NavLink>
)}
```

---

## Correção do Bug de Comentários

| Comportamento | Original (Bug) | Corrigido |
|---|---|---|
| Persistência | `localStorage.setItem('comments_' + taskId, ...)` | `POST /api/tasks/:id/comments` |
| Leitura | `JSON.parse(localStorage.getItem(...))` | `GET /api/tasks/:id/comments` |
| Visibilidade | Apenas no mesmo browser | Todos os usuários do projeto |
| Persistência após limpar browser | Perdida | Permanente no banco |

---

## Propriedades de Corretude

**Propriedade 1 — Autor correto**
Para todo comentário criado, `comment.userId` deve ser igual a `req.session.user.id` da requisição que o criou — nunca um valor enviado pelo cliente.

**Propriedade 2 — Ordem cronológica**
Para toda lista de comentários de uma tarefa, `comments[i].createdAt <= comments[i+1].createdAt` para todo i.
