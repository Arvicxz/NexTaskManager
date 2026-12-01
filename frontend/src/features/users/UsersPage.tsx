import { useMemo, useState } from 'react'
import { Navigate } from 'react-router'
import { useAuthStore } from '../../store/authStore'
import {
  useAdminUsers,
  useDeleteUser,
  useResetRequests,
  useCreateResetLink,
  type AdminUser,
  type ResetLink,
} from '../../hooks/useUsers'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { button, field, table } from '../../components/ui/styles'
import { toast } from '../../store/toastStore'

// Nome (singular/plural) e cor do selo de cada papel
const ROLE_META: Record<AdminUser['role'], { label: string; plural: string; badge: string }> = {
  ADMIN: { label: 'Administrador', plural: 'administradores', badge: 'bg-rose-50 text-rose-700 border-rose-200/70' },
  MANAGER: { label: 'Gerente', plural: 'gerentes', badge: 'bg-brand-50 text-brand-700 border-brand-200/70' },
  MEMBER: { label: 'Membro', plural: 'membros', badge: 'bg-slate-50 text-slate-600 border-slate-200' },
}

// Formata a data como DD/MM/AAAA
function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// ── Modal de confirmação de exclusão ─────────────────────────────────────────

// Props do modal de exclusão
interface DeleteModalProps {
  // Usuário que será excluído
  user: AdminUser
  // Confirma a exclusão
  onConfirm: () => void
  // Fecha sem excluir
  onCancel: () => void
  // Exclusão em andamento
  isPending: boolean
}

/** Pede confirmação antes de excluir um usuário. */
function UserDeleteModal({ user, onConfirm, onCancel, isPending }: DeleteModalProps) {
  return (
    <Modal
      open
      onClose={onCancel}
      size="sm"
      title="Excluir usuário?"
      busy={isPending}
      footer={
        <>
          <button type="button" onClick={onCancel} disabled={isPending} className={button.ghost}>
            Cancelar
          </button>
          <button type="button" onClick={onConfirm} disabled={isPending} className={button.danger}>
            {isPending ? 'Excluindo…' : 'Excluir usuário'}
          </button>
        </>
      }
    >
      {/* Aviso com nome e email do usuário */}
      <p className="text-sm text-slate-600">
        A conta de <span className="font-semibold text-slate-900">{user.name}</span> ({user.email}) será
        excluída. Esta ação não pode ser desfeita.
      </p>
    </Modal>
  )
}

// ── Modal com o link de redefinição ──────────────────────────────────────────

// Props do modal do link de redefinição
interface ResetLinkModalProps {
  // Nome de quem vai receber o link
  userName: string
  // Link gerado (URL e validade)
  link: ResetLink
  // Fecha o modal
  onClose: () => void
}

/** Mostra o link de redefinição gerado, com botão de copiar. */
function ResetLinkModal({ userName, link, onClose }: ResetLinkModalProps) {
  // Indica que o link já foi copiado
  const [copied, setCopied] = useState(false)

  // Copia o link para a área de transferência
  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      // Clipboard API exige contexto seguro e permissão — o campo continua selecionável
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.')
    }
  }

  // Horário de expiração (HH:MM)
  const expiresAt = new Date(link.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <Modal
      open
      onClose={onClose}
      title="Link de redefinição de senha"
      description={`Para ${userName}`}
      footer={
        <>
          <button type="button" onClick={onClose} className={button.ghost}>
            Fechar
          </button>
          <button type="button" onClick={copy} className={button.primary}>
            <Icon name={copied ? 'check' : 'key'} className="h-4 w-4" />
            {copied ? 'Copiado' : 'Copiar link'}
          </button>
        </>
      }
    >
      {/* Instruções de uso do link */}
      <p className="mb-3 text-sm text-slate-600">
        Entregue este link por um canal seguro. Ele vale por 30 minutos, funciona uma única vez e{' '}
        <span className="font-semibold text-slate-900">não será mostrado novamente</span>.
      </p>
      {/* Campo só leitura com o link (seleciona tudo ao focar) */}
      <label htmlFor="reset-link" className="sr-only">
        Link de redefinição
      </label>
      <input
        id="reset-link"
        readOnly
        value={link.url}
        onFocus={(e) => e.currentTarget.select()}
        className={`${field.input} font-mono text-xs`}
      />
      {/* Horário de expiração */}
      <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
        <Icon name="clock" className="h-3.5 w-3.5" />
        Expira às {expiresAt}
      </p>
    </Modal>
  )
}

// ── Página principal ──────────────────────────────────────────────────────────

/** Página de administração de usuários (só administradores). */
export default function UsersPage() {
  // Usuário logado
  const { user: currentUser } = useAuthStore()
  // Lista de todos os usuários
  const { data: users = [], isLoading, error } = useAdminUsers()
  // Mutação de exclusão
  const { mutate: deleteUser, isPending: deleting } = useDeleteUser()
  // Usuário aguardando confirmação de exclusão
  const [userToDelete, setUserToDelete] = useState<AdminUser | null>(null)
  // Pedidos de recuperação de senha pendentes
  const { data: resetRequests = [] } = useResetRequests()
  // Mutação que gera o link de redefinição
  const { mutate: createResetLink, isPending: creatingLink } = useCreateResetLink()
  // Link recém-gerado (abre o modal)
  const [generated, setGenerated] = useState<{ userName: string; link: ResetLink } | null>(null)
  // Texto da busca
  const [query, setQuery] = useState('')

  // Filtra por nome ou email (sem diferenciar maiúsculas)
  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
  }, [users, query])

  // Guard de role no frontend — backend também rejeita com 403
  if (currentUser?.role !== 'ADMIN') {
    return <Navigate to="/" replace />
  }

  // Exclui o usuário confirmado e avisa o resultado
  function handleConfirmDelete() {
    if (!userToDelete) return
    // Guarda o nome antes de limpar o estado
    const name = userToDelete.name
    deleteUser(userToDelete.id, {
      onSuccess: () => {
        setUserToDelete(null)
        toast.success(`${name} excluído(a)`)
      },
      onError: (err: any) => toast.error(err.response?.data?.message ?? 'Não foi possível excluir o usuário'),
    })
  }

  // Gera o link de redefinição e abre o modal com ele
  function handleGenerateLink(userId: string, userName: string) {
    createResetLink(userId, {
      onSuccess: (link) => setGenerated({ userName, link }),
      onError: () => toast.error('Não foi possível gerar o link. Tente novamente.'),
    })
  }

  // Quantidade de usuários por papel
  const roleCounts = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
      {/* Introdução + resumo de contas por papel */}
      <div>
        <p className="text-sm text-slate-500">Gerencie as contas e o acesso das pessoas ao sistema.</p>
        {!isLoading && users.length > 0 && (
          <p className="mt-1 text-xs text-slate-400">
            {users.length} {users.length === 1 ? 'conta' : 'contas'} •{' '}
            {(['ADMIN', 'MANAGER', 'MEMBER'] as const)
              .map((r) => {
                // Usa singular ou plural conforme a quantidade
                const n = roleCounts[r] ?? 0
                return `${n} ${n === 1 ? ROLE_META[r].label.toLowerCase() : ROLE_META[r].plural}`
              })
              .join(' • ')}
          </p>
        )}
      </div>

      {/* Erro ao carregar a lista */}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          Erro ao carregar usuários. Recarregue a página para tentar novamente.
        </div>
      )}

      {/* Pedidos de recuperação de senha */}
      {resetRequests.length > 0 && (
        <section
          aria-labelledby="reset-requests-title"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-card"
        >
          {/* Cabeçalho com total de pedidos */}
          <div className="mb-3 flex items-center gap-2">
            <span className="rounded-lg bg-amber-100 p-1.5 text-amber-700">
              <Icon name="key" className="h-4 w-4" />
            </span>
            <div>
              <h2 id="reset-requests-title" className="text-sm font-bold text-amber-900">
                Pedidos de recuperação de senha ({resetRequests.length})
              </h2>
              <p className="text-xs text-amber-800/80">Gere um link e entregue à pessoa por um canal seguro.</p>
            </div>
          </div>
          {/* Um item por pedido, com botão "Gerar link" */}
          <ul className="space-y-2">
            {resetRequests.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-amber-100 bg-white px-3 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true">
                    <Avatar name={r.user.name} size="sm" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">{r.user.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {r.user.email} • pedido em {formatDate(r.createdAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerateLink(r.user.id, r.user.name)}
                  disabled={creatingLink}
                  className={button.sm.primary}
                >
                  Gerar link
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Busca */}
      <div className="relative max-w-sm">
        <Icon
          name="search"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <label htmlFor="users-search" className="sr-only">
          Buscar usuário
        </label>
        <input
          id="users-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome ou e-mail…"
          className={`${field.input} bg-white py-1.5 pl-9`}
        />
      </div>

      {/* Tabela */}
      <div className={table.wrapper}>
        <table className={table.table}>
          <thead>
            <tr className={table.headRow}>
              <th scope="col" className={table.th}>Usuário</th>
              <th scope="col" className={table.th}>Papel</th>
              <th scope="col" className={`${table.th} hidden md:table-cell`}>Criado em</th>
              <th scope="col" className={`${table.th} text-right`}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* Carregando: 4 linhas fantasma */}
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td className={table.td}>
                    <div className="flex items-center gap-3">
                      <div className="h-7 w-7 rounded-full bg-slate-200" />
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-32 rounded bg-slate-200" />
                        <div className="h-3 w-40 rounded bg-slate-100" />
                      </div>
                    </div>
                  </td>
                  <td className={table.td}>
                    <div className="h-5 w-20 rounded-md bg-slate-200" />
                  </td>
                  <td className={`${table.td} hidden md:table-cell`}>
                    <div className="h-3.5 w-20 rounded bg-slate-200" />
                  </td>
                  <td className={table.td} />
                </tr>
              ))
            ) : filteredUsers.length === 0 ? (
              // Vazio: sem usuários ou busca sem resultado
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-400">
                  {users.length === 0 ? 'Nenhum usuário cadastrado.' : `Nenhum usuário encontrado para "${query}".`}
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => {
                // Dados do papel e se a linha é o próprio usuário logado
                const role = ROLE_META[u.role]
                const isSelf = u.id === currentUser?.id
                return (
                  <tr key={u.id} className={table.row}>
                    {/* Avatar, nome e email */}
                    <td className={table.td}>
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true">
                          <Avatar name={u.name} size="sm" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800">
                            {u.name}
                            {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-400">(você)</span>}
                          </p>
                          <p className="truncate text-xs text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    {/* Selo do papel */}
                    <td className={`${table.td} whitespace-nowrap`}>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${role.badge}`}>
                        {role.label}
                      </span>
                    </td>
                    {/* Data de criação (oculta em telas pequenas) */}
                    <td className={`${table.td} hidden whitespace-nowrap tabular-nums text-slate-500 md:table-cell`}>
                      {formatDate(u.createdAt)}
                    </td>
                    {/* Ações: redefinir senha e excluir */}
                    <td className={`${table.td} whitespace-nowrap text-right`}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleGenerateLink(u.id, u.name)}
                          disabled={creatingLink}
                          className={`${button.link} rounded-md px-2 py-1 hover:bg-brand-50`}
                          aria-label={`Gerar link de redefinição de senha para ${u.name}`}
                        >
                          <Icon name="key" className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Redefinir senha</span>
                        </button>
                        {/* Ninguém pode excluir a própria conta */}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setUserToDelete(u)}
                            className={button.iconDanger}
                            aria-label={`Excluir ${u.name}`}
                          >
                            <Icon name="trash" className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal do link gerado */}
      {generated && (
        <ResetLinkModal userName={generated.userName} link={generated.link} onClose={() => setGenerated(null)} />
      )}

      {/* Modal de confirmação de exclusão */}
      {userToDelete && (
        <UserDeleteModal
          user={userToDelete}
          onConfirm={handleConfirmDelete}
          onCancel={() => setUserToDelete(null)}
          isPending={deleting}
        />
      )}
    </div>
  )
}
