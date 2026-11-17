import fp from 'fastify-plugin'
import fastifyCors from '@fastify/cors'
import { env } from '../config/env.js'

export default fp(async (fastify) => {
  await fastify.register(fastifyCors, {
    // Lista fechada e validada em config/cors-origins.ts (nunca "*")
    origin: env.CORS_ORIGINS,
    credentials: true, // necessário para enviar/receber cookies
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  })
})
