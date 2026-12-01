// Deve ser a primeira importação — valida .env e encerra o processo se inválido
import { env } from './config/env.js'

import { buildApp } from './app.js'

/** Monta o app e sobe o servidor HTTP na porta configurada. */
async function bootstrap() {
  const app = await buildApp()
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' })
  } catch (err) {
    // Falha ao subir o servidor: loga e encerra com erro
    app.log.error(err)
    process.exit(1)
  }
}

// Inicia o servidor; qualquer erro não tratado encerra o processo
bootstrap().catch((err) => {
  console.error(err)
  process.exit(1)
})
