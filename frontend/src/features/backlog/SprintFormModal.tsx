import { useState, useEffect, useId } from 'react'
import { z } from 'zod'
import { useCreateSprint, useUpdateSprint, type Sprint } from '../../hooks/useSprints'
import { Modal } from '../../components/ui/Modal'
import { button, field } from '../../components/ui/styles'
import { toast } from '../../store/toastStore'

// Validação: nome obrigatório e término não antes do início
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

// Props do modal de sprint
interface SprintFormModalProps {
  open: boolean
  onClose: () => void
  projectId: string
  sprint?: Sprint // modo edição
}

/** Modal para criar ou editar uma sprint. */
export function SprintFormModal({ open, onClose, projectId, sprint }: SprintFormModalProps) {
  // Com sprint recebida, o modal está em modo edição
  const isEdit = !!sprint
  // Id único para ligar o botão do rodapé ao form
  const formId = useId()
  // Mutações de criar e atualizar sprint
  const { mutate: createSprint, isPending: creating } = useCreateSprint()
  const { mutate: updateSprint, isPending: updating } = useUpdateSprint()

  // Campos do formulário
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  // Erros por campo e erro do servidor
  const [errors, setErrors] = useState<{ name?: string; endDate?: string }>({})
  const [serverError, setServerError] = useState('')

  // Pré-popula no modo edição
  useEffect(() => {
    if (sprint) {
      setName(sprint.name)
      setStartDate(sprint.startDate ? sprint.startDate.slice(0, 10) : '')
      setEndDate(sprint.endDate ? sprint.endDate.slice(0, 10) : '')
    } else {
      // Criação: campos vazios
      setName('')
      setStartDate('')
      setEndDate('')
    }
    // Limpa erros ao abrir/trocar de sprint
    setErrors({})
    setServerError('')
  }, [sprint, open])

  // Valida e envia o formulário (cria ou atualiza)
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Valida e guarda o primeiro erro de cada campo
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

    // Monta o payload: datas vazias viram undefined, preenchidas viram ISO
    const payload = {
      name: parsed.data.name,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate).toISOString() : undefined,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate).toISOString() : undefined,
    }

    // Edição: atualiza a sprint existente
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
      // Criação: cria a sprint no projeto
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

  // Alguma mutação em andamento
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
          {/* Rodapé: cancelar e enviar o form */}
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
        {/* Nome (obrigatório) */}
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

        {/* Datas de início e término */}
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
            {/* min impede escolher data antes do início */}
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
