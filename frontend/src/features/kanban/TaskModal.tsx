import { useState, useEffect, useId } from 'react'
import { z } from 'zod'
import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { useSprints } from '../../hooks/useSprints'
import { useCreateTask, useUpdateTask, type Task, type TaskStatus, type TaskPriority } from '../../hooks/useKanban'
import { CommentSection } from '../comments/CommentSection'
import { Modal } from '../../components/ui/Modal'
import { button, field } from '../../components/ui/styles'
import { PRIORITY_META, STATUS_META, STATUS_ORDER } from '../../lib/taskMeta'
import { toast } from '../../store/toastStore'

// Validação do formulário: só o título é obrigatório
const TaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']).optional(),
  assignedToUserId: z.string().uuid().optional().or(z.literal('')),
  sprintId: z.string().uuid().optional().or(z.literal('')),
  dueDate: z.string().optional(),
})

// Classes padrão de rótulo e campo
const labelClass = field.label
const fieldClass = field.input

// Props do modal de tarefa
interface TaskModalProps {
  open: boolean
  onClose: () => void
  task?: Task // modo edição
  defaultSprintId?: string
}

/** Modal para criar ou editar uma tarefa (com comentários na edição). */
export function TaskModal({ open, onClose, task, defaultSprintId }: TaskModalProps) {
  // Com tarefa recebida, o modal está em modo edição
  const isEdit = !!task
  // Id único para ligar o botão do rodapé ao form
  const formId = useId()
  // Projeto ativo, seus membros e sprints
  const { activeProjectId } = useProjectStore()
  const { data: project } = useProject(activeProjectId)
  const { data: sprints } = useSprints(activeProjectId)
  // Mutações de criar e atualizar tarefa
  const { mutate: createTask, isPending: creating } = useCreateTask()
  const { mutate: updateTask, isPending: updating } = useUpdateTask()

  // Campos do formulário
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [assignedToUserId, setAssignedToUserId] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [dueDate, setDueDate] = useState('')
  // Mensagens de erro (validação e servidor)
  const [titleError, setTitleError] = useState('')
  const [serverError, setServerError] = useState('')

  // Pré-popula no modo edição
  useEffect(() => {
    if (task) {
      setTitle(task.title)
      setDescription(task.description ?? '')
      setPriority(task.priority)
      setStatus(task.status)
      setAssignedToUserId(task.assignedToUserId ?? '')
      setSprintId(task.sprintId ?? '')
      setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '')
    } else {
      // Criação: valores padrão, sprint sugerida pela página
      setTitle('')
      setDescription('')
      setPriority('medium')
      setStatus('todo')
      setAssignedToUserId('')
      setSprintId(defaultSprintId ?? '')
      setDueDate('')
    }
    // Limpa erros ao abrir/trocar de tarefa
    setTitleError('')
    setServerError('')
  }, [task, open, defaultSprintId])

  // Fechado ou sem projeto: não renderiza nada
  if (!open || !activeProjectId) return null

  // Valida e envia o formulário (cria ou atualiza)
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    // Valida os campos com o schema
    const parsed = TaskSchema.safeParse({ title, description, priority, status, assignedToUserId, sprintId, dueDate })
    if (!parsed.success) {
      setTitleError(parsed.error.issues[0].message)
      return
    }
    setTitleError('')

    // Monta o payload: campos vazios viram undefined, data vira ISO
    const payload = {
      title: parsed.data.title,
      description: parsed.data.description || undefined,
      priority: parsed.data.priority,
      status: parsed.data.status,
      assignedToUserId: parsed.data.assignedToUserId || undefined,
      sprintId: parsed.data.sprintId || undefined,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate).toISOString() : undefined,
    }

    // Edição: atualiza a tarefa existente
    if (isEdit) {
      updateTask(
        { id: task.id, ...payload },
        {
          onSuccess: () => {
            toast.success('Tarefa atualizada')
            onClose()
          },
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao salvar'),
        }
      )
    } else {
      // Criação: cria a tarefa no projeto ativo
      createTask(
        { ...payload, projectId: activeProjectId! },
        {
          onSuccess: () => {
            toast.success('Tarefa criada')
            onClose()
          },
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao criar'),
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
      size="lg"
      title={isEdit ? 'Editar tarefa' : 'Nova tarefa'}
      busy={isPending}
      footer={
        <>
          {/* Rodapé: cancelar e enviar o form */}
          <button type="button" onClick={onClose} disabled={isPending} className={button.ghost}>
            Cancelar
          </button>
          <button type="submit" form={formId} disabled={isPending} className={button.primary}>
            {isPending ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Criar tarefa'}
          </button>
        </>
      }
    >
          <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Título (obrigatório) */}
            <div>
              <label htmlFor="task-title" className={labelClass}>
                Título *
              </label>
              <input
                id="task-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Implementar filtro avançado de relatórios"
                aria-invalid={!!titleError}
                aria-describedby={titleError ? 'task-title-error' : undefined}
                className={fieldClass}
              />
              {titleError && (
                <p id="task-title-error" className="mt-1 text-xs text-rose-600">
                  {titleError}
                </p>
              )}
            </div>

            {/* Descrição */}
            <div>
              <label htmlFor="task-description" className={labelClass}>
                Descrição <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <textarea
                id="task-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${fieldClass} resize-none`}
              />
            </div>

            {/* Prioridade e status */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-priority" className={labelClass}>
                  Prioridade
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className={fieldClass}
                >
                  {(['low', 'medium', 'high'] as const).map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="task-status" className={labelClass}>
                  Status
                </label>
                <select
                  id="task-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className={fieldClass}
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_META[s].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Responsável (membros do projeto) e sprint */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-assignee" className={labelClass}>
                  Responsável
                </label>
                <select
                  id="task-assignee"
                  value={assignedToUserId}
                  onChange={(e) => setAssignedToUserId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Sem responsável</option>
                  {project?.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="task-sprint" className={labelClass}>
                  Sprint
                </label>
                <select
                  id="task-sprint"
                  value={sprintId}
                  onChange={(e) => setSprintId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Sem sprint</option>
                  {sprints?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prazo */}
            <div>
              <label htmlFor="task-due" className={labelClass}>
                Prazo <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={fieldClass}
              />
            </div>

            {/* Erro vindo do servidor */}
            {serverError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
                {serverError}
              </p>
            )}
          </form>

          {/* Seção de comentários — só no modo edição */}
          {isEdit && task && (
            <div className="mt-6">
              <CommentSection taskId={task.id} />
            </div>
          )}
    </Modal>
  )
}
