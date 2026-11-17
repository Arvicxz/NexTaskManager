import { PrismaClient } from '@prisma/client'
import { Redis } from 'ioredis'
import { afterAll, afterEach, beforeAll } from 'vitest'

// Testes sem banco (ex.: env.test.ts) rodam sem TEST_DATABASE_URL
const url = process.env.TEST_DATABASE_URL

if (url) {
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const redis = new Redis(process.env.REDIS_URL!)

  beforeAll(async () => {
    await prisma.$connect()
  })

  // Limpa os dados após cada teste, na ordem que respeita as FKs
  afterEach(async () => {
    // Zera contadores/bloqueios de rate limit para um teste não afetar o outro
    const rl = await redis.keys('rl:*')
    if (rl.length) await redis.del(...rl)
    await prisma.auditLog.deleteMany()
    await prisma.comment.deleteMany()
    await prisma.task.deleteMany()
    await prisma.projectMember.deleteMany()
    await prisma.sprint.deleteMany()
    await prisma.project.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
    await redis.quit()
  })
}
