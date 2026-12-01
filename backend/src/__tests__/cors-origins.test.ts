import { describe, expect, it } from 'vitest'
import { parseCorsOrigins } from '../config/cors-origins.js'

// Testa a leitura e a validação da lista de origens do CORS
describe('parseCorsOrigins', () => {
  // Garante que "*" e curingas no domínio são recusados
  it('recusa curinga', () => {
    expect(() => parseCorsOrigins('*', 'production')).toThrow(/curinga/)
    expect(() => parseCorsOrigins('https://*.exemplo.com', 'development')).toThrow(/curinga/)
  })

  // Garante que a lista é separada por vírgula e perde a "/" final
  it('aceita lista e normaliza barra final', () => {
    expect(parseCorsOrigins('https://a.com/, https://b.com', 'production')).toEqual(['https://a.com', 'https://b.com'])
  })

  // Garante que origem com caminho, outro esquema ou texto inválido falha
  it('recusa caminho e esquemas não http(s)', () => {
    expect(() => parseCorsOrigins('https://a.com/app', 'production')).toThrow()
    expect(() => parseCorsOrigins('ftp://a.com', 'development')).toThrow()
    expect(() => parseCorsOrigins('nao-e-url', 'development')).toThrow()
  })

  // Garante que produção só aceita https e nunca localhost
  it('em produção exige https e recusa localhost', () => {
    expect(() => parseCorsOrigins('http://a.com', 'production')).toThrow(/https/)
    expect(() => parseCorsOrigins('https://localhost:5173', 'production')).toThrow(/localhost/)
  })

  // Garante que em dev o front local (http) é liberado
  it('em desenvolvimento permite http://localhost', () => {
    expect(parseCorsOrigins('http://localhost:5173', 'development')).toEqual(['http://localhost:5173'])
  })
})
