import { describe, expect, it } from 'vitest'
import { parseCorsOrigins } from '../config/cors-origins.js'

describe('parseCorsOrigins', () => {
  it('recusa curinga', () => {
    expect(() => parseCorsOrigins('*', 'production')).toThrow(/curinga/)
    expect(() => parseCorsOrigins('https://*.exemplo.com', 'development')).toThrow(/curinga/)
  })

  it('aceita lista e normaliza barra final', () => {
    expect(parseCorsOrigins('https://a.com/, https://b.com', 'production')).toEqual(['https://a.com', 'https://b.com'])
  })

  it('recusa caminho e esquemas não http(s)', () => {
    expect(() => parseCorsOrigins('https://a.com/app', 'production')).toThrow()
    expect(() => parseCorsOrigins('ftp://a.com', 'development')).toThrow()
    expect(() => parseCorsOrigins('nao-e-url', 'development')).toThrow()
  })

  it('em produção exige https e recusa localhost', () => {
    expect(() => parseCorsOrigins('http://a.com', 'production')).toThrow(/https/)
    expect(() => parseCorsOrigins('https://localhost:5173', 'production')).toThrow(/localhost/)
  })

  it('em desenvolvimento permite http://localhost', () => {
    expect(parseCorsOrigins('http://localhost:5173', 'development')).toEqual(['http://localhost:5173'])
  })
})
