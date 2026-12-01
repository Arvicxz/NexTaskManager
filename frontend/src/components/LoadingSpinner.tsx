/** Spinner de tela cheia, mostrado enquanto algo carrega. */
export function LoadingSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      {/* Círculo girando, com rótulo para leitores de tela */}
      <div
        className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-brand-600"
        role="status"
        aria-label="Carregando"
      />
    </div>
  )
}
