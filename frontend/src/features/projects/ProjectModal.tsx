import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import api from '../../lib/api'
import type { ProjectSummary } from '../../hooks/useProjects'
import type { ProjectMemberUser } from '../../hooks/useProject'

const ProjectSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  description: z.string().optional(),
  memberIds: z.array(z.string().uuid()).default([]),
})

interface ProjectModalProps {
  open: boolean
  onClose: () => void
  project?: ProjectSummary & { members?: ProjectMemberUser[] } // modo edição
}

export function ProjectModal({ open, onClose, project }: ProjectModalProps) {
  const queryClient = useQueryClient()
  const isEdit = !!project

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [availableUsers, setAvailableUsers] = useState<ProjectMemberUser[]>([])
  const [nameError, setNameError] = useState('')
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  // Carrega lista de usuários ao abrir
  useEffect(() => {
    if (!open) return
    api.get<ProjectMemberUser[]>('/api/users').then((r) => setAvailableUsers(r.data))
  }, [open])

  // Pré-popula campos no modo edição
  useEffect(() => {
    if (project) {
      setName(project.name)
      setDescription(project.description ?? '')
      setSelectedMemberIds(project.members?.map((m) => m.id) ?? [])
    } else {
      setName('')
      setDescription('')
      setSelectedMemberIds([])
    }
    setNameError('')
    setServerError('')
  }, [project, open])

  function toggleMember(userId: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    const parsed = ProjectSchema.safeParse({ name, description, memberIds: selectedMemberIds })
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message)
      return
    }
    setNameError('')

    try {
      setLoading(true)
      if (isEdit) {
        await api.put(`/api/projects/${project.id}`, parsed.data)
        queryClient.invalidateQueries({ queryKey: ['project', project.id] })
      } else {
        await api.post('/api/projects', parsed.data)
      }
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      onClose()
    } catch (err: any) {
      setServerError(err.response?.data?.message ?? 'Erro ao salvar projeto')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Editar projeto' : 'Novo projeto'}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold text-gray-900">
          {isEdit ? 'Editar projeto' : 'Novo projeto'}
        </h2>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Nome */}
          <div>
            <label htmlFor="proj-name" className="mb-1 block text-sm font-medium text-gray-700">
              Nome
            </label>
            <input
              id="proj-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'proj-name-error' : undefined}
            />
            {nameError && (
              <p id="proj-name-error" className="mt-1 text-xs text-red-600" role="alert">
                {nameError}
              </p>
            )}
          </div>

          {/* Descrição */}
          <div>
            <label htmlFor="proj-desc" className="mb-1 block text-sm font-medium text-gray-700">
              Descrição <span className="text-gray-400">(opcional)</span>
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 resize-none"
            />
          </div>

          {/* Membros */}
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Membros</p>
            <div className="max-h-40 overflow-y-auto space-y-1 rounded-lg border border-gray-200 p-2">
              {availableUsers.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-2">Carregando...</p>
              )}
              {availableUsers.map((user) => (
                <label
                  key={user.id}
                  className="flex items-center gap-2 cursor-pointer rounded px-2 py-1 hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedMemberIds.includes(user.id)}
                    onChange={() => toggleMember(user.id)}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">{user.name}</span>
                  <span className="text-xs text-gray-400 ml-auto">{user.email}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Erro do servidor */}
          {serverError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
              {serverError}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
