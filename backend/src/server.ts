// Deve ser a primeira importação — valida .env e encerra o processo se inválido
import { env } from './config/env.js'

import { buildApp } from './app.js'

async function bootstrap() {
  const app = await buildApp()
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

bootstrap().catch((err) => {
  console.error(err)
  process.exit(1)
})
