import type { FastifyInstance } from 'fastify'
import supertest from 'supertest'
import { describe, expect, it } from 'vitest'
import { buildApp } from '../app.js'
import { parseTrustProxy } from '../config/trust-proxy.js'

describe('parseTrustProxy', () => {
  it('interpreta os formatos aceitos', () => {
    expect(parseTrustProxy(undefined)).toBe(false)
    expect(parseTrustProxy('')).toBe(false)
    expect(parseTrustProxy('false')).toBe(false)
    expect(parseTrustProxy('true')).toBe(true)
    expect(() => parseTrustProxy('1')).toThrow(/IPs\/CIDRs/)
    expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1'])
  })
})

describe.skipIf(!process.env.TEST_DATABASE_URL)('trustProxy + rate limit por IP (integração)', () => {
  const hit = async (app: FastifyInstance, i: number) =>
    supertest(app.server)
      .post('/api/auth/register')
      .set('X-Forwarded-For', `203.0.113.${i}`)
      .send({ name: 'U', email: `p${i}@t.com`, password: 'chuva-forte-sobre-a-serra' })

  it('sem trustProxy, X-Forwarded-For é ignorado (não dá para fugir do limite)', async () => {
    const app = await buildApp({ logger: false, trustProxy: false })
    await app.ready()
    const statuses: number[] = []
    for (let i = 1; i <= 6; i++) statuses.push((await hit(app, i)).status)
    await app.close()
    expect(statuses[5]).toBe(429)
  })

  it('com proxy confiável, cada IP do X-Forwarded-For tem seu próprio limite', async () => {
    const app = await buildApp({ logger: false, trustProxy: ['127.0.0.1', '::1', '::ffff:127.0.0.1'] })
    await app.ready()
    const statuses: number[] = []
    for (let i = 1; i <= 6; i++) statuses.push((await hit(app, i)).status)
    await app.close()
    expect(statuses.every((s) => s === 201)).toBe(true)
  })
})
