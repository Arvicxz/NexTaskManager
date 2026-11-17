import { describe, expect, it } from 'vitest'
import { parsePage, MAX_TAKE, MAX_PAGE } from '../common/pagination.js'
import { ListTasksQuerySchema } from '../modules/tasks/task.schema.js'

describe('parsePage', () => {
  it('aplica o teto por padrão', () => {
    expect(parsePage({})).toEqual({ skip: 0, take: MAX_TAKE })
  })
  it('calcula skip', () => {
    expect(parsePage({ page: '3', take: '10' })).toEqual({ skip: 20, take: 10 })
  })
  it.each([{ take: String(MAX_TAKE + 1) }, { take: '0' }, { page: '0' }, { page: String(MAX_PAGE + 1) }, { page: 'x' }])(
    'rejeita %o',
    (q) => expect(parsePage(q)).toHaveProperty('error'),
  )
})

describe('ListTasksQuerySchema', () => {
  const projectId = '11111111-1111-4111-8111-111111111111'
  it('limita take a 500 e page ao teto', () => {
    expect(ListTasksQuerySchema.safeParse({ projectId, take: '500' }).success).toBe(true)
    expect(ListTasksQuerySchema.safeParse({ projectId, take: '501' }).success).toBe(false)
    expect(ListTasksQuerySchema.safeParse({ projectId, page: String(MAX_PAGE + 1) }).success).toBe(false)
  })
})
