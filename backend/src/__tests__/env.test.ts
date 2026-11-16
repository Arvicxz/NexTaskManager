import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('Validação de env', () => {
  it('encerra com código != 0 e lista SESSION_SECRET quando ele está ausente', () => {
    // Processo filho com env isolado — não polui o processo do Vitest
    const childEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      DATABASE_URL: 'postgresql://x',
      REDIS_URL: 'redis://x',
      CORS_ORIGIN: 'http://localhost:5173',
    }

    let status = 0
    let stderr = ''
    let stdout = ''
    try {
      execFileSync(process.execPath, ['--import', 'tsx', 'src/config/env.ts'], {
        env: childEnv,
        stdio: 'pipe',
      })
    } catch (e: any) {
      status = e.status
      stderr = e.stderr?.toString() ?? ''
      stdout = e.stdout?.toString() ?? ''
    }

    expect(status).not.toBe(0)
    // console.error escreve no stderr
    expect(stderr + stdout).toContain('SESSION_SECRET')
    expect(stderr).toContain('Variáveis de ambiente inválidas')
  })
})
