import fp from 'fastify-plugin'
import { PrismaClient } from '@prisma/client'

// Tipagem: fastify.prisma fica disponível em toda a app
declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient
  }
}

/** Plugin que conecta o Prisma e o expõe em fastify.prisma. */
export default fp(async (fastify) => {
  // Cria o client e abre a conexão com o banco
  const prisma = new PrismaClient()
  await prisma.$connect()

  // Disponibiliza o client na instância
  fastify.decorate('prisma', prisma)

  // Fecha a conexão ao desligar o servidor
  fastify.addHook('onClose', async () => {
    await prisma.$disconnect()
  })
})
