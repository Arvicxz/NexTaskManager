import { useState, useEffect, useId, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import api from '../../lib/api'
import type { ProjectSummary } from '../../hooks/useProjects'
import type { ProjectMemberUser } from '../../hooks/useProject'
import { useAuthStore } from '../../store/authStore'
import { useProjectStore } from '../../store/projectStore'
import { Modal } from '../../components/ui/Modal'
import { Icon } from '../../components/ui/Icon'
import { Avatar } from '../../components/ui/Avatar'
import { button, field } from '../../components/ui/styles'
import { toast } from '../../store/toastStore'
import { useUserSearch, type DirectoryUser } from '../../hooks/useUserSearch'

// Validação: nome obrigatório e membros como lista de UUIDs
const ProjectSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  description: z.string().optional(),
  memberIds: z.array(z.string().uuid()).default([]),
})

// Props do modal de projeto
interface ProjectModalProps {
  open: boolean
  onClose: () => void
  project?: ProjectSummary & { members?: ProjectMemberUser[] } // modo edição
}

/** Modal para criar ou editar um projeto e escolher seus membros. */
export function ProjectModal({ open, onClose, project }: ProjectModalProps) {
  // Cache do React Query
  const queryClient = useQueryClient()
  // Com projeto recebido, o modal está em modo edição
  const isEdit = !!project
  // Id único para ligar o botão do rodapé ao form
  const formId = useId()
  // Usuário logado e ação de trocar o projeto ativo
  const currentUser = useAuthStore((s) => s.user)
  const setActiveProjectId = useProjectStore((s) => s.setActiveProjectId)
  // GET /api/users/search é liberado para ADMIN e MANAGER
  const canPickMembers = currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER'

  // Campos do formulário
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  // Texto da busca de membros
  const [memberQuery, setMemberQuery] = useState('')
  // Erros e estado de envio
  const [nameError, setNameError] = useState('')
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  // Busca usuários (só com modal aberto e permissão)
  const {
    data: searchResults = [],
    isLoading: loadingUsers,
    isFetching: searchingUsers,
    isError: usersError,
  } = useUserSearch(memberQuery, open && canPickMembers)

  // Nomes dos selecionados, para os chips continuarem visíveis quando a busca muda a lista
  const [knownUsers, setKnownUsers] = useState<Record<string, DirectoryUser>>({})
  // Guarda cada usuário que aparece na busca
  useEffect(() => {
    if (searchResults.length === 0) return
    setKnownUsers((prev) => {
      const next = { ...prev }
      for (const u of searchResults) next[u.id] = u
      return next
    })
  }, [searchResults])

  // Pré-popula campos no modo edição
  useEffect(() => {
    if (project) {
      setName(project.name)
      setDescription(project.description ?? '')
      setSelectedMemberIds(project.members?.map((m) => m.id) ?? [])
      setKnownUsers(Object.fromEntries((project.members ?? []).map((m) => [m.id, m])))
    } else {
      // Criação: campos vazios
      setName('')
      setDescription('')
      setSelectedMemberIds([])
    }
    // Limpa busca e erros ao abrir/trocar de projeto
    setMemberQuery('')
    setNameError('')
    setServerError('')
  }, [project, open])

  // O criador entra no projeto automaticamente (backend), então não aparece na lista
  const selectableUsers = useMemo(
    () => searchResults.filter((u) => u.id !== currentUser?.id),
    [searchResults, currentUser?.id]
  )

  // Marca ou desmarca um membro
  function toggleMember(userId: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    )
  }

  // Valida e salva o projeto (cria ou atualiza)
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Valida os campos com o schema
    const parsed = ProjectSchema.safeParse({ name, description, memberIds: selectedMemberIds })
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message)
      return
    }
    setNameError('')

    try {
      setLoading(true)
      // Edição: PUT e recarrega o projeto
      if (isEdit) {
        await api.put(`/api/projects/${project.id}`, parsed.data)
        queryClient.invalidateQueries({ queryKey: ['project', project.id] })
        toast.success('Projeto atualizado')
      } else {
        // Criação: POST do novo projeto
        const res = await api.post<{ id: string }>('/api/projects', parsed.data)
        // Abre o projeto recém-criado
        setActiveProjectId(res.data.id)
        toast.success(`${parsed.data.name} criado`)
      }
      // Atualiza a lista de projetos e fecha
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      onClose()
    } catch (err: any) {
      setServerError(err.response?.data?.message ?? 'Erro ao salvar projeto')
    } finally {
      setLoading(false)
    }
  }

  // Total de membros escolhidos, sem contar o próprio usuário
  const selectedCount = selectedMemberIds.filter((id) => id !== currentUser?.id).length

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar projeto' : 'Novo projeto'}
      description={isEdit ? undefined : 'Você será o dono do projeto e poderá gerenciar suas sprints.'}
      busy={loading}
      footer={
        <>
          {/* Rodapé: cancelar e enviar o form */}
          <button type="button" onClick={onClose} disabled={loading} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" form={formId} disabled={loading} className={button.primary}>
            {loading ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Criar projeto'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Nome (obrigatório) */}
        <div>
          <label htmlFor="proj-name" className={field.label}>
            Nome *
          </label>
          <input
            id="proj-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Plataforma de relatórios"
            className={field.input}
            aria-invalid={!!nameError}
            aria-describedby={nameError ? 'proj-name-error' : undefined}
          />
          {nameError && (
            <p id="proj-name-error" className={field.error} role="alert">
              {nameError}
            </p>
          )}
        </div>

        {/* Descrição */}
        <div>
          <label htmlFor="proj-desc" className={field.label}>
            Descrição <span className={field.optional}>(opcional)</span>
          </label>
          <textarea
            id="proj-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Objetivo do projeto, em uma ou duas frases"
            className={`${field.input} resize-none`}
          />
        </div>

        {/* Membros */}
        <fieldset>
          <div className="mb-1 flex items-center justify-between">
            <legend className={`${field.label} mb-0`}>Membros</legend>
            {/* Contador de selecionados */}
            {canPickMembers && selectedCount > 0 && (
              <span className="text-xs font-medium text-brand-700">
                {selectedCount} {selectedCount === 1 ? 'selecionado' : 'selecionados'}
              </span>
            )}
          </div>

          {/* Sem permissão: só um aviso; com permissão: seletor */}
          {!canPickMembers ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-500">
              Você entra no projeto automaticamente. Apenas administradores e gerentes podem escolher outros membros.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              {/* Chips dos membros selecionados (clique remove) */}
              {selectedCount > 0 && (
                <ul className="flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50/60 p-2" aria-label="Membros selecionados">
                  {selectedMemberIds
                    .filter((id) => id !== currentUser?.id)
                    .map((id) => {
                      // Usa o nome conhecido ou um genérico
                      const name = knownUsers[id]?.name ?? 'Usuário'
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            onClick={() => toggleMember(id)}
                            className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-white py-0.5 pl-2 pr-1 text-xs font-medium text-brand-700 hover:border-rose-200 hover:text-rose-700"
                            aria-label={`Remover ${name}`}
                          >
                            {name}
                            <Icon name="close" className="h-3 w-3" />
                          </button>
                        </li>
                      )
                    })}
                </ul>
              )}
              {/* Campo de busca de usuários */}
              <div className="relative border-b border-slate-200">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Buscar por nome ou e-mail…"
                  aria-label="Buscar membros"
                  className="w-full bg-white py-2 pl-8 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              {/* Resultados: carregando, erro, vazio ou lista com checkbox */}
              <ul className={`max-h-48 divide-y divide-slate-100 overflow-y-auto transition-opacity ${searchingUsers ? 'opacity-60' : ''}`} aria-busy={searchingUsers}>
                {loadingUsers ? (
                  <li className="px-3 py-3 text-xs text-slate-400">Carregando usuários…</li>
                ) : usersError ? (
                  <li className="px-3 py-3 text-xs text-rose-600" role="alert">
                    Não foi possível carregar os usuários.
                  </li>
                ) : selectableUsers.length === 0 ? (
                  <li className="px-3 py-3 text-xs text-slate-400">
                    {memberQuery ? 'Nenhum usuário encontrado.' : 'Nenhum outro usuário cadastrado.'}
                  </li>
                ) : (
                  selectableUsers.map((user) => {
                    // Usuário já está selecionado?
                    const checked = selectedMemberIds.includes(user.id)
                    return (
                      <li key={user.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors ${
                            checked ? 'bg-brand-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMember(user.id)}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                          />
                          <span aria-hidden="true">
                            <Avatar name={user.name} size="xs" />
                          </span>
                          {/* Nome e e-mail do usuário */}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-700">{user.name}</span>
                            <span className="block truncate text-xs text-slate-400">{user.email}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })
                )}
              </ul>
            </div>
          )}
        </fieldset>

        {/* Erro vindo do servidor */}
        {serverError && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {serverError}
          </p>
        )}
      </form>
    </Modal>
  )
}
