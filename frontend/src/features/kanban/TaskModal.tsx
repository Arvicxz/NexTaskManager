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

const TaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']).optional(),
  assignedToUserId: z.string().uuid().optional().or(z.literal('')),
  sprintId: z.string().uuid().optional().or(z.literal('')),
  dueDate: z.string().optional(),
})

const labelClass = field.label
const fieldClass = field.input

interface TaskModalProps {
  open: boolean
  onClose: () => void
  task?: Task // modo edição
  defaultSprintId?: string
}

export function TaskModal({ open, onClose, task, defaultSprintId }: TaskModalProps) {
  const isEdit = !!task
  const formId = useId()
  const { activeProjectId } = useProjectStore()
  const { data: project } = useProject(activeProjectId)
  const { data: sprints } = useSprints(activeProjectId)
  const { mutate: createTask, isPending: creating } = useCreateTask()
  const { mutate: updateTask, isPending: updating } = useUpdateTask()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [assignedToUserId, setAssignedToUserId] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [dueDate, setDueDate] = useState('')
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
      setTitle('')
      setDescription('')
      setPriority('medium')
      setStatus('todo')
      setAssignedToUserId('')
      setSprintId(defaultSprintId ?? '')
      setDueDate('')
    }
    setTitleError('')
    setServerError('')
  }, [task, open, defaultSprintId])

  if (!open || !activeProjectId) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError('')

    const parsed = TaskSchema.safeParse({ title, description, priority, status, assignedToUserId, sprintId, dueDate })
    if (!parsed.success) {
      setTitleError(parsed.error.issues[0].message)
      return
    }
    setTitleError('')

    const payload = {
      title: parsed.data.title,
      description: parsed.data.description || undefined,
      priority: parsed.data.priority,
      status: parsed.data.status,
      assignedToUserId: parsed.data.assignedToUserId || undefined,
      sprintId: parsed.data.sprintId || undefined,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate).toISOString() : undefined,
    }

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
