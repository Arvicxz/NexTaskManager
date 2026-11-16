import { PrismaClient } from '@prisma/client'
import { afterAll, afterEach, beforeAll } from 'vitest'

// Testes sem banco (ex.: env.test.ts) rodam sem TEST_DATABASE_URL
const url = process.env.TEST_DATABASE_URL

if (url) {
  const prisma = new PrismaClient({ datasources: { db: { url } } })

  beforeAll(async () => {
    await prisma.$connect()
  })

  // Limpa os dados após cada teste, na ordem que respeita as FKs
  afterEach(async () => {
    await prisma.comment.deleteMany()
    await prisma.task.deleteMany()
    await prisma.projectMember.deleteMany()
    await prisma.sprint.deleteMany()
    await prisma.project.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })
}
