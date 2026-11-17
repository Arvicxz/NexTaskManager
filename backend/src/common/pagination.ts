import { z } from 'zod'

/**
 * Limites globais de volume de resposta.
 * - page: teto evita `skip` gigante (varredura cara no banco);
 * - take: teto por requisição. Listas simples devolvem array e aplicam o teto por padrão,
 *   então nenhuma rota devolve conjunto ilimitado.
 */
export const MAX_PAGE = 10_000
export const MAX_TAKE = 200 // listas gerais (usuários, comentários, projetos, sprints, pedidos de reset)
export const MAX_TASK_TAKE = 500 // tarefas: o frontend carrega backlog/relatórios de uma vez

export const pageField = z.coerce.number().int().min(1).max(MAX_PAGE).default(1)
export const takeField = (max = MAX_TAKE, def = max) => z.coerce.number().int().min(1).max(max).default(def)

export const PageQuerySchema = z.object({
  page: pageField,
  take: takeField(),
})

/** Converte a query em { skip, take } ou devolve a mensagem de erro (400). */
export function parsePage(query: unknown): { skip: number; take: number } | { error: string } {
  const r = PageQuerySchema.safeParse(query)
  if (!r.success) return { error: r.error.issues[0].message }
  return { skip: (r.data.page - 1) * r.data.take, take: r.data.take }
}
