import { useToastStore } from '../../store/toastStore'

/** Renderiza a fila de toasts. Montado uma vez no Layout. */
export function Toaster() {
  // Lê a fila e a ação de fechar do store
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  return (
    // Área fixa no canto inferior direito, anunciada a leitores de tela
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2"
      role="status"
      aria-live="polite"
    >
      {/* Cada toast é um botão: clicar dispensa */}
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => dismiss(t.id)}
          className="pointer-events-auto flex animate-toast-in items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-raised"
        >
          {/* Bolinha: vermelha para erro, verde para sucesso */}
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${t.tone === 'error' ? 'bg-rose-400' : 'bg-emerald-400'}`}
            aria-hidden="true"
          />
          <span>{t.message}</span>
          <span className="sr-only">(clique para dispensar)</span>
        </button>
      ))}
    </div>
  )
}
