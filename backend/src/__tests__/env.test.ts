import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

// Testa a validação das variáveis de ambiente na subida do app
describe('Validação de env', () => {
  // Garante que faltar SESSION_SECRET derruba o processo com erro claro
  it('encerra com código != 0 e lista SESSION_SECRET quando ele está ausente', () => {
    // Processo filho com env isolado — não polui o processo do Vitest
    // Prepara: env com tudo, menos SESSION_SECRET
    const childEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      DATABASE_URL: 'postgresql://x',
      REDIS_URL: 'redis://x',
      CORS_ORIGIN: 'http://localhost:5173',
    }

    // Guarda o código de saída e as saídas do processo filho
    let status = 0
    let stderr = ''
    let stdout = ''
    // Executa: roda o env.ts num processo separado
    try {
      execFileSync(process.execPath, ['--import', 'tsx', 'src/config/env.ts'], {
        env: childEnv,
        stdio: 'pipe',
      })
    } catch (e: any) {
      // Processo falhou: captura status e mensagens
      status = e.status
      stderr = e.stderr?.toString() ?? ''
      stdout = e.stdout?.toString() ?? ''
    }

    // Verifica: o processo saiu com erro
    expect(status).not.toBe(0)
    // console.error escreve no stderr
    // Verifica: a mensagem cita a variável que falta
    expect(stderr + stdout).toContain('SESSION_SECRET')
    expect(stderr).toContain('Variáveis de ambiente inválidas')
  })
})
