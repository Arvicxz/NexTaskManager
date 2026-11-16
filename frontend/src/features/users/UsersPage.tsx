import { useState } from 'react'
import { Navigate } from 'react-router'
import { useAuthStore } from '../../store/authStore'
import { useAdminUsers, useDeleteUser, type AdminUser } from '../../hooks/useUsers'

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

// ── Página principal ──────────────────────────────────────────────────────────

export default function UsersPage() {
  const { user: currentUser } = useAuthStore()
  const { data: users = [], isLoading, error } = useAdminUsers()
  const { mutate: deleteUser, isPending: deleting } = useDeleteUser()
  const [userToDelete, setUserToDelete] = useState<AdminUser | null>(null)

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
