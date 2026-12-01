import { describe, expect, it } from 'vitest'
import { parsePage, MAX_TAKE, MAX_PAGE } from '../common/pagination.js'
import { ListTasksQuerySchema } from '../modules/tasks/task.schema.js'

// Testa a conversão de page/take em skip/take
describe('parsePage', () => {
  // Garante que sem parâmetros usa a página 1 e o limite máximo
  it('aplica o teto por padrão', () => {
    expect(parsePage({})).toEqual({ skip: 0, take: MAX_TAKE })
  })
  // Garante que página 3 com 10 itens pula 20 registros
  it('calcula skip', () => {
    expect(parsePage({ page: '3', take: '10' })).toEqual({ skip: 20, take: 10 })
  })
  // Valores inválidos: acima do teto, zero ou não numéricos
  // Garante que cada um retorna erro
  it.each([{ take: String(MAX_TAKE + 1) }, { take: '0' }, { page: '0' }, { page: String(MAX_PAGE + 1) }, { page: 'x' }])(
    'rejeita %o',
    (q) => expect(parsePage(q)).toHaveProperty('error'),
  )
})

// Testa os limites de paginação na listagem de tarefas
describe('ListTasksQuerySchema', () => {
  // UUID válido fixo usado como projeto
  const projectId = '11111111-1111-4111-8111-111111111111'
  // Garante que take vai até 500 e page não passa do teto
  it('limita take a 500 e page ao teto', () => {
    expect(ListTasksQuerySchema.safeParse({ projectId, take: '500' }).success).toBe(true)
    expect(ListTasksQuerySchema.safeParse({ projectId, take: '501' }).success).toBe(false)
    expect(ListTasksQuerySchema.safeParse({ projectId, page: String(MAX_PAGE + 1) }).success).toBe(false)
  })
})
