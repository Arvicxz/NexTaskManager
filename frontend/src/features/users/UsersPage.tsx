import { useState } from 'react'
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

const ROLE_BADGES: Record<AdminUser['role'], { label: string; className: string }> = {
  ADMIN: { label: 'Admin', className: 'bg-red-100 text-red-700' },
  MANAGER: { label: 'Gerente', className: 'bg-purple-100 text-purple-700' },
  MEMBER: { label: 'Membro', className: 'bg-gray-100 text-gray-600' },
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

// ── Modal de confirmação de exclusão ─────────────────────────────────────────

interface DeleteModalProps {
  user: AdminUser
  onConfirm: () => void
  onCancel: () => void
  isPending: boolean
}

function UserDeleteModal({ user, onConfirm, onCancel, isPending }: DeleteModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-base font-bold text-gray-900 mb-2">Deletar usuário</h2>
        <p className="text-sm text-gray-600 mb-6">
          Tem certeza que deseja deletar{' '}
          <span className="font-semibold text-gray-900">{user.name}</span>? Esta ação não pode
          ser desfeita.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="flex-1 rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            {isPending ? 'Deletando...' : 'Deletar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Modal com o link de redefinição ──────────────────────────────────────────

interface ResetLinkModalProps {
  userName: string
  link: ResetLink
  onClose: () => void
}

function ResetLinkModal({ userName, link, onClose }: ResetLinkModalProps) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(link.url)
    setCopied(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-2 text-base font-bold text-gray-900">Link de redefinição de senha</h2>
        <p className="mb-3 text-sm text-gray-600">
          Entregue este link a <span className="font-semibold text-gray-900">{userName}</span> por
          um canal seguro. Ele vale por 30 minutos, funciona uma única vez e{' '}
          <span className="font-semibold">não será mostrado novamente</span>.
        </p>
        <input
          readOnly
          value={link.url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Link de redefinição"
          className="mb-1 w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs text-gray-700"
        />
        <p className="mb-5 text-xs text-gray-400">
          Expira às{' '}
          {new Date(link.expiresAt).toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={copy}
            className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            {copied ? 'Copiado!' : 'Copiar link'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Página principal ──────────────────────────────────────────────────────────

export default function UsersPage() {
  const { user: currentUser } = useAuthStore()
  const { data: users = [], isLoading, error } = useAdminUsers()
  const { mutate: deleteUser, isPending: deleting } = useDeleteUser()
  const [userToDelete, setUserToDelete] = useState<AdminUser | null>(null)
  const { data: resetRequests = [] } = useResetRequests()
  const { mutate: createResetLink, isPending: creatingLink, error: linkError } = useCreateResetLink()
  const [generated, setGenerated] = useState<{ userName: string; link: ResetLink } | null>(null)

  // Guard de role no frontend — backend também rejeita com 403
  if (currentUser?.role !== 'ADMIN') {
    return <Navigate to="/" replace />
  }

  function handleConfirmDelete() {
    if (!userToDelete) return
    deleteUser(userToDelete.id, {
      onSuccess: () => setUserToDelete(null),
    })
  }

  function handleGenerateLink(userId: string, userName: string) {
    createResetLink(userId, {
      onSuccess: (link) => setGenerated({ userName, link }),
    })
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Usuários</h1>
        <p className="text-sm text-gray-500 mt-1">Gerencie as contas de usuários do sistema.</p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
          Erro ao carregar usuários. Tente novamente.
        </div>
      )}

      {linkError && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600" role="alert">
          Não foi possível gerar o link. Tente novamente.
        </div>
      )}

      {resetRequests.length > 0 && (
        <section
          aria-labelledby="reset-requests-title"
          className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <h2 id="reset-requests-title" className="mb-3 text-sm font-semibold text-amber-900">
            Pedidos de recuperação de senha ({resetRequests.length})
          </h2>
          <ul className="space-y-2">
            {resetRequests.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-gray-800">{r.user.name}</p>
                  <p className="truncate text-xs text-gray-500">
                    {r.user.email} · pedido em {formatDate(r.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerateLink(r.user.id, r.user.name)}
                  disabled={creatingLink}
                  className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Gerar link
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-3 text-left font-medium text-gray-500">Nome</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">E-mail</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Role</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Criado em</th>
              <th className="px-4 py-3 text-right font-medium text-gray-500">Ações</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-b border-gray-50 animate-pulse">
                  <td className="px-4 py-3">
                    <div className="h-4 w-32 rounded bg-gray-200" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-40 rounded bg-gray-200" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-5 w-16 rounded-full bg-gray-200" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-24 rounded bg-gray-200" />
                  </td>
                  <td className="px-4 py-3" />
                </tr>
              ))
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const badge = ROLE_BADGES[u.role]
                const isSelf = u.id === currentUser?.id
                return (
                  <tr key={u.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {u.name}
                      {isSelf && (
                        <span className="ml-2 text-xs text-gray-400">(você)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleGenerateLink(u.id, u.name)}
                        disabled={creatingLink}
                        className="mr-3 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        aria-label={`Gerar link de redefinição de senha para ${u.name}`}
                      >
                        Redefinir senha
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setUserToDelete(u)}
                          className="text-xs text-red-500 hover:text-red-700 font-medium"
                          aria-label={`Deletar ${u.name}`}
                        >
                          Deletar
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {generated && (
        <ResetLinkModal
          userName={generated.userName}
          link={generated.link}
          onClose={() => setGenerated(null)}
        />
      )}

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
