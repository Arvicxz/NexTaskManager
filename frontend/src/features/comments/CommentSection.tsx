import { useState } from 'react'
import { useComments, useCreateComment } from '../../hooks/useComments'

interface CommentSectionProps {
  taskId: string
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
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

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
}

export function CommentSection({ taskId }: CommentSectionProps) {
  const { data: comments = [], isLoading } = useComments(taskId)
  const { mutate: createComment, isPending } = useCreateComment(taskId)
  const [text, setText] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return

    createComment(trimmed, {
      onSuccess: () => setText(''),
    })
  }

  return (
    <div className="mt-6 border-t border-gray-100 pt-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">
        Comentários {comments.length > 0 && <span className="text-gray-400">({comments.length})</span>}
      </h3>

      {/* Lista de comentários */}
      <div className="space-y-3 mb-4">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="flex gap-2 animate-pulse">
                <div className="h-7 w-7 rounded-full bg-gray-200 shrink-0" />
                <div className="flex-1 space-y-1">
                  <div className="h-3 w-24 rounded bg-gray-200" />
                  <div className="h-3 w-full rounded bg-gray-200" />
                </div>
              </div>
            ))}
          </div>
        ) : comments.length === 0 ? (
          <p className="text-xs text-gray-400 italic">Nenhum comentário ainda. Seja o primeiro!</p>
        ) : (
          comments.map((comment) => (
            <div key={comment.id} className="flex gap-2">
              {/* Avatar com iniciais */}
              <div
                className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-semibold shrink-0"
                aria-hidden="true"
              >
                {getInitials(comment.author.name)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-medium text-gray-800">{comment.author.name}</span>
                  <span className="text-xs text-gray-400">{formatRelativeDate(comment.createdAt)}</span>
                </div>
                <p className="text-sm text-gray-700 mt-0.5 break-words">{comment.text}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Formulário de novo comentário */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreva um comentário..."
          rows={2}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 resize-none"
          aria-label="Novo comentário"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!text.trim() || isPending}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? 'Enviando...' : 'Comentar'}
          </button>
        </div>
      </form>
    </div>
  )
}
