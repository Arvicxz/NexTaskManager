import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { parseTrustProxy } from '../config/trust-proxy.js'

// Testa a leitura da configuração de trustProxy
describe('parseTrustProxy', () => {
  // Garante: vazio/"false" = false, "true" = true, lista vira array
  // e número de saltos ("1") é recusado
  it('interpreta os formatos aceitos', () => {
    expect(parseTrustProxy(undefined)).toBe(false)
    expect(parseTrustProxy('')).toBe(false)
    expect(parseTrustProxy('false')).toBe(false)
    expect(parseTrustProxy('true')).toBe(true)
    expect(() => parseTrustProxy('1')).toThrow(/IPs\/CIDRs/)
    expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1'])
  })
})

// Testa o rate limit por IP com e sem proxy confiável (precisa de banco)
describe.skipIf(!process.env.TEST_DATABASE_URL)('trustProxy + rate limit por IP (integração)', () => {
  // Helper: tenta registrar um usuário vindo do IP 203.0.113.<i>
  const hit = async (app: FastifyInstance, i: number) =>
    supertest(app.server)
      .post('/api/auth/register')
      .set('X-Forwarded-For', `203.0.113.${i}`)
      .send({ name: 'U', email: `p${i}@t.com`, password: 'chuva-forte-sobre-a-serra' })

  // Garante que, sem proxy confiável, todos contam como o mesmo IP
  it('sem trustProxy, X-Forwarded-For é ignorado (não dá para fugir do limite)', async () => {
    // Prepara: app que não confia em proxy
    const app = await buildApp({ logger: false, trustProxy: false })
    await app.ready()
    // Executa: 6 registros, cada um com um IP falso diferente
    const statuses: number[] = []
    for (let i = 1; i <= 6; i++) statuses.push((await hit(app, i)).status)
    await app.close()
    // Verifica: o 6º é bloqueado com 429
    expect(statuses[5]).toBe(429)
  })

  // Garante que, com proxy confiável, cada IP tem seu próprio contador
  it('com proxy confiável, cada IP do X-Forwarded-For tem seu próprio limite', async () => {
    // Prepara: app que confia no proxy local
    const app = await buildApp({ logger: false, trustProxy: ['127.0.0.1', '::1', '::ffff:127.0.0.1'] })
    await app.ready()
    // Executa: 6 registros, cada um de um IP diferente
    const statuses: number[] = []
    for (let i = 1; i <= 6; i++) statuses.push((await hit(app, i)).status)
    await app.close()
    // Verifica: todos criados com 201
    expect(statuses.every((s) => s === 201)).toBe(true)
  })
})
