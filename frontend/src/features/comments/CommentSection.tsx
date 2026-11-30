import { useState } from 'react'
import { useComments, useCreateComment } from '../../hooks/useComments'
import { useAuthStore } from '../../store/authStore'
import { Avatar } from '../../components/ui/Avatar'
import { button, field } from '../../components/ui/styles'

/** Mesmo limite do backend (comment.schema.ts). */
const MAX_LENGTH = 2000

interface CommentSectionProps {
  taskId: string
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr)
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60_000)
  const diffHours = Math.floor(diffMs / 3_600_000)
  const diffDays = Math.floor(diffMs / 86_400_000)

  if (diffMin < 1) return 'agora mesmo'
  if (diffMin < 60) return `há ${diffMin} min`
  if (diffHours < 24) return `há ${diffHours}h`
  if (diffDays === 1) return 'ontem'
  if (diffDays < 30) return `há ${diffDays} dias`
  return date.toLocaleDateString('pt-BR')
}

export function CommentSection({ taskId }: CommentSectionProps) {
  const { data: comments = [], isLoading, isError } = useComments(taskId)
  const { mutate: createComment, isPending } = useCreateComment(taskId)
  const currentUser = useAuthStore((s) => s.user)
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const trimmed = text.trim()
  const tooLong = text.length > MAX_LENGTH

  function submit() {
    if (!trimmed || tooLong || isPending) return
    setError('')
    createComment(trimmed, {
      onSuccess: () => setText(''),
      onError: (err: any) => setError(err.response?.data?.message ?? 'Não foi possível enviar o comentário'),
    })
  }

  return (
    <section aria-labelledby={`comments-${taskId}`} className="border-t border-slate-200 pt-5">
      <h3 id={`comments-${taskId}`} className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
        Comentários
        {comments.length > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
            {comments.length}
          </span>
        )}
      </h3>

      {/* Lista */}
      <div className="mb-4" aria-live="polite">
        {isLoading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2].map((i) => (
              <div key={i} className="flex animate-pulse gap-3">
                <div className="h-7 w-7 shrink-0 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-24 rounded bg-slate-200" />
                  <div className="h-8 w-full rounded-lg bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <p className="text-xs text-rose-600" role="alert">
            Não foi possível carregar os comentários.
          </p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum comentário ainda. Registre decisões e dúvidas sobre a tarefa aqui.</p>
        ) : (
          <ol className="space-y-3">
            {comments.map((comment) => {
              const mine = comment.author.id === currentUser?.id
              return (
                <li key={comment.id} className="flex gap-3">
                  <span aria-hidden="true">
                    <Avatar name={comment.author.name} size="sm" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        {comment.author.name}
                        {mine && <span className="ml-1 font-normal text-slate-400">(você)</span>}
                      </span>
                      <time
                        dateTime={comment.createdAt}
                        title={new Date(comment.createdAt).toLocaleString('pt-BR')}
                        className="text-[11px] text-slate-400"
                      >
                        {formatRelativeDate(comment.createdAt)}
                      </time>
                    </div>
                    <p
                      className={`mt-1 whitespace-pre-wrap break-words rounded-lg rounded-tl-sm px-3 py-2 text-sm text-slate-700 ${
                        mine ? 'bg-brand-50' : 'bg-slate-50'
                      }`}
                    >
                      {comment.text}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {/* Novo comentário */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="space-y-2"
      >
        <label htmlFor={`new-comment-${taskId}`} className="sr-only">
          Novo comentário
        </label>
        <textarea
          id={`new-comment-${taskId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Ctrl/⌘ + Enter envia
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="Escreva um comentário…"
          rows={2}
          aria-invalid={tooLong || !!error}
          aria-describedby={`comment-help-${taskId}`}
          className={`${field.input} resize-y`}
        />
        {error && (
          <p className={field.error} role="alert">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <p id={`comment-help-${taskId}`} className="text-[11px] text-slate-400">
            <span className={tooLong ? 'font-semibold text-rose-600' : ''}>
              {text.length}/{MAX_LENGTH}
            </span>
            <span className="hidden sm:inline"> • Ctrl+Enter para enviar</span>
          </p>
          <button type="submit" disabled={!trimmed || tooLong || isPending} className={button.sm.primary}>
            {isPending ? 'Enviando…' : 'Comentar'}
          </button>
        </div>
      </form>
    </section>
  )
}
