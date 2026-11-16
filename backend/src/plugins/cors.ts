import fp from 'fastify-plugin'
import fastifyCors from '@fastify/cors'
import { env } from '../config/env.js'

export default fp(async (fastify) => {
  await fastify.register(fastifyCors, {
    origin: env.CORS_ORIGIN,
    credentials: true, // necessário para enviar/receber cookies
  })
})
