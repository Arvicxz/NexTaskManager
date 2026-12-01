import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vitest/config'

// Carrega backend/.env.test (ver .env.test.example) — nunca o .env de desenvolvimento
const testEnv: Record<string, string> = existsSync('.env.test')
  ? (parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>)
  : {}

// Configuração do Vitest para o backend
export default defineConfig({
  test: {
    // Roda no Node, com describe/it/expect globais
    environment: 'node',
    globals: true,
    // Pega todos os arquivos .test.ts e .spec.ts dentro de src
    include: ['src/**/*.{test,spec}.ts'],
    // Roda o setup (limpeza de banco/Redis) junto dos testes
    setupFiles: ['./src/__tests__/setup.ts'],
    // Tempo máximo por teste e por hook (ms)
    testTimeout: 15000,
    hookTimeout: 30000,
    // Arquivos rodam em série: todos compartilham o mesmo banco de teste
    fileParallelism: false,
    // Variáveis de ambiente usadas durante os testes
    env: {
      ...testEnv,
      NODE_ENV: 'test',
      // O app (PrismaClient) lê DATABASE_URL — aponta para o banco de teste
      DATABASE_URL: testEnv.TEST_DATABASE_URL ?? '',
    },
  },
})
