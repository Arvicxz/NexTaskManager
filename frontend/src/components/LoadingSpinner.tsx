export function LoadingSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div
        className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-brand-600"
        role="status"
        aria-label="Carregando"
      />
    </div>
  )
}
