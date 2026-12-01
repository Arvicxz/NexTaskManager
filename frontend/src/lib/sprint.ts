// Um dia em milissegundos
const DAY_MS = 24 * 60 * 60 * 1000

/** Dias inteiros até o fim da sprint (negativo se já passou). null sem data de término. */
export function daysRemaining(endDate: string | null, now = new Date()): number | null {
  if (!endDate) return null
  // Arredonda para cima: qualquer fração conta como 1 dia
  return Math.ceil((new Date(endDate).getTime() - now.getTime()) / DAY_MS)
}

/** Texto curto para o prazo: "5 dias restantes", "Termina hoje", "Atrasada 2 dias". */
export function describeDeadline(endDate: string | null, now = new Date()): string | null {
  const days = daysRemaining(endDate, now)
  if (days === null) return null
  if (days > 1) return `${days} dias restantes`
  if (days === 1) return '1 dia restante'
  if (days === 0) return 'Termina hoje'
  // Dias negativos: sprint atrasada (singular/plural)
  const late = Math.abs(days)
  return `Atrasada ${late} ${late === 1 ? 'dia' : 'dias'}`
}

/** Fração do tempo da sprint já decorrida (0–1). null sem as duas datas. */
export function elapsedFraction(
  startDate: string | null,
  endDate: string | null,
  now = new Date()
): number | null {
  if (!startDate || !endDate) return null
  const start = new Date(startDate).getTime()
  const end = new Date(endDate).getTime()
  // Período inválido: fim antes ou igual ao início
  if (end <= start) return null
  // Limita o resultado entre 0 e 1
  return Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)))
}
