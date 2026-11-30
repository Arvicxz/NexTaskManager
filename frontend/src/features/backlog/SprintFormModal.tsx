import { useState, useEffect, useId } from 'react'
import { z } from 'zod'
import { useCreateSprint, useUpdateSprint, type Sprint } from '../../hooks/useSprints'
import { Modal } from '../../components/ui/Modal'
import { button, field } from '../../components/ui/styles'
import { toast } from '../../store/toastStore'

const SprintFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome é obrigatório'),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, {
    message: 'O término não pode ser antes do início',
    path: ['endDate'],
  })

interface SprintFormModalProps {
  open: boolean
  onClose: () => void
  projectId: string
  sprint?: Sprint // modo edição
}

export function SprintFormModal({ open, onClose, projectId, sprint }: SprintFormModalProps) {
  const isEdit = !!sprint
  const formId = useId()
  const { mutate: createSprint, isPending: creating } = useCreateSprint()
  const { mutate: updateSprint, isPending: updating } = useUpdateSprint()

  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [errors, setErrors] = useState<{ name?: string; endDate?: string }>({})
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
    setErrors({})
    setServerError('')
  }, [sprint, open])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    const parsed = SprintFormSchema.safeParse({ name, startDate, endDate })
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof errors
        next[key] ??= issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})

    const payload = {
      name: parsed.data.name,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate).toISOString() : undefined,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate).toISOString() : undefined,
    }

    if (isEdit) {
      updateSprint(
        { id: sprint.id, projectId, ...payload },
        {
          onSuccess: () => {
            toast.success('Sprint atualizada')
            onClose()
          },
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao salvar sprint'),
        }
      )
    } else {
      createSprint(
        { projectId, ...payload },
        {
          onSuccess: () => {
            toast.success(`${payload.name} criada`)
            onClose()
          },
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao criar sprint'),
        }
      )
    }
  }

  const isPending = creating || updating

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Editar sprint' : 'Nova sprint'}
      description={isEdit ? undefined : 'A sprint começa como planejada; inicie-a quando a equipe estiver pronta.'}
      busy={isPending}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isPending} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" form={formId} disabled={isPending} className={button.primary}>
            {isPending ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Criar sprint'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="sprint-name" className={field.label}>
            Nome *
          </label>
          <input
            id="sprint-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Sprint 15"
            className={field.input}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'sprint-name-error' : undefined}
          />
          {errors.name && (
            <p id="sprint-name-error" className={field.error} role="alert">
              {errors.name}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sprint-start" className={field.label}>
              Início <span className={field.optional}>(opcional)</span>
            </label>
            <input
              id="sprint-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={field.input}
            />
          </div>
          <div>
            <label htmlFor="sprint-end" className={field.label}>
              Término <span className={field.optional}>(opcional)</span>
            </label>
            <input
              id="sprint-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className={field.input}
              aria-invalid={!!errors.endDate}
              aria-describedby={errors.endDate ? 'sprint-end-error' : undefined}
            />
            {errors.endDate && (
              <p id="sprint-end-error" className={field.error} role="alert">
                {errors.endDate}
              </p>
            )}
          </div>
        </div>

        {serverError && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {serverError}
          </p>
        )}
      </form>
    </Modal>
  )
}
