import { useState, useEffect } from 'react'
import { z } from 'zod'
import { useCreateSprint, useUpdateSprint, type Sprint } from '../../hooks/useSprints'

const SprintFormSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

interface SprintFormModalProps {
  open: boolean
  onClose: () => void
  projectId: string
  sprint?: Sprint // modo edição
}

export function SprintFormModal({ open, onClose, projectId, sprint }: SprintFormModalProps) {
  const isEdit = !!sprint
  const { mutate: createSprint, isPending: creating } = useCreateSprint()
  const { mutate: updateSprint, isPending: updating } = useUpdateSprint()

  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [nameError, setNameError] = useState('')
  const [serverError, setServerError] = useState('')

  // Pré-popula no modo edição
  useEffect(() => {
    if (sprint) {
      setName(sprint.name)
      setStartDate(sprint.startDate ? sprint.startDate.slice(0, 10) : '')
      setEndDate(sprint.endDate ? sprint.endDate.slice(0, 10) : '')
    } else {
      setName('')
      setStartDate('')
      setEndDate('')
    }
    setNameError('')
    setServerError('')
  }, [sprint, open])

  if (!open) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    const parsed = SprintFormSchema.safeParse({ name, startDate, endDate })
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message)
      return
    }
    setNameError('')

    const payload = {
      name: parsed.data.name,
      startDate: parsed.data.startDate
        ? new Date(parsed.data.startDate).toISOString()
        : undefined,
      endDate: parsed.data.endDate
        ? new Date(parsed.data.endDate).toISOString()
        : undefined,
    }

    if (isEdit) {
      updateSprint(
        { id: sprint.id, projectId, ...payload },
        {
          onSuccess: () => onClose(),
          onError: (err: any) =>
            setServerError(err.response?.data?.message ?? 'Erro ao salvar sprint'),
        }
      )
    } else {
      createSprint(
        { projectId, ...payload },
        {
          onSuccess: () => onClose(),
          onError: (err: any) =>
            setServerError(err.response?.data?.message ?? 'Erro ao criar sprint'),
        }
      )
    }
  }

  const isPending = creating || updating

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Editar sprint' : 'Nova sprint'}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold text-gray-900">
          {isEdit ? 'Editar sprint' : 'Nova sprint'}
        </h2>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Nome */}
          <div>
            <label htmlFor="sprint-name" className="mb-1 block text-sm font-medium text-gray-700">
              Nome
            </label>
            <input
              id="sprint-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'sprint-name-error' : undefined}
            />
            {nameError && (
              <p id="sprint-name-error" className="mt-1 text-xs text-red-600" role="alert">
                {nameError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Data de início */}
            <div>
              <label htmlFor="sprint-start" className="mb-1 block text-sm font-medium text-gray-700">
                Início <span className="text-gray-400">(opcional)</span>
              </label>
              <input
                id="sprint-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            {/* Data de término */}
            <div>
              <label htmlFor="sprint-end" className="mb-1 block text-sm font-medium text-gray-700">
                Término <span className="text-gray-400">(opcional)</span>
              </label>
              <input
                id="sprint-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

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
              disabled={isPending}
              className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isPending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
