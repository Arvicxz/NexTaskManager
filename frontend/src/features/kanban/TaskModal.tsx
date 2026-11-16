import { useState, useEffect } from 'react'
import { z } from 'zod'
import { useProjectStore } from '../../store/projectStore'
import { useProject } from '../../hooks/useProject'
import { useSprints } from '../../hooks/useSprints'
import { useCreateTask, useUpdateTask, type Task, type TaskStatus, type TaskPriority } from '../../hooks/useKanban'
import { CommentSection } from '../comments/CommentSection'

const TaskSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['backlog', 'todo', 'doing', 'testing', 'review', 'done']).optional(),
  assignedToUserId: z.string().uuid().optional().or(z.literal('')),
  sprintId: z.string().uuid().optional().or(z.literal('')),
  dueDate: z.string().optional(),
})

interface TaskModalProps {
  open: boolean
  onClose: () => void
  task?: Task // modo edição
  defaultSprintId?: string
}

export function TaskModal({ open, onClose, task, defaultSprintId }: TaskModalProps) {
  const isEdit = !!task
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
          onSuccess: () => onClose(),
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao salvar'),
        }
      )
    } else {
      createTask(
        { ...payload, projectId: activeProjectId! },
        {
          onSuccess: () => onClose(),
          onError: (err: any) => setServerError(err.response?.data?.message ?? 'Erro ao criar'),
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
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-screen overflow-y-auto">
        <h2 className="mb-4 text-lg font-bold text-gray-900">
          {isEdit ? 'Editar tarefa' : 'Nova tarefa'}
        </h2>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Título */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Título</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
            {titleError && <p className="mt-1 text-xs text-red-600">{titleError}</p>}
          </div>

          {/* Descrição */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Descrição <span className="text-gray-400">(opcional)</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Prioridade */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Prioridade</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="low">Baixa</option>
                <option value="medium">Média</option>
                <option value="high">Alta</option>
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="backlog">Backlog</option>
                <option value="todo">A Fazer</option>
                <option value="doing">Em Andamento</option>
                <option value="testing">Testando</option>
                <option value="review">Revisão</option>
                <option value="done">Concluído</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Responsável */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Responsável</label>
              <select
                value={assignedToUserId}
                onChange={(e) => setAssignedToUserId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="">Sem responsável</option>
                {project?.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            {/* Sprint */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Sprint</label>
              <select
                value={sprintId}
                onChange={(e) => setSprintId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="">Sem sprint</option>
                {sprints?.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Data de vencimento */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Data de vencimento <span className="text-gray-400">(opcional)</span>
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          </div>

          {serverError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{serverError}</p>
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

        {/* Seção de comentários — só no modo edição */}
        {isEdit && task && <CommentSection taskId={task.id} />}
      </div>
    </div>
  )
}
