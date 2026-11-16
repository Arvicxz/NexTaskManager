import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vitest/config'

// Carrega backend/.env.test (ver .env.test.example) — nunca o .env de desenvolvimento
const testEnv: Record<string, string> = existsSync('.env.test')
  ? (parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>)
  : {}

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.{test,spec}.ts'],
    setupFiles: ['./src/__tests__/setup.ts'],
    testTimeout: 15000,
    hookTimeout: 30000,
    // Arquivos rodam em série: todos compartilham o mesmo banco de teste
    fileParallelism: false,
    env: {
      ...testEnv,
      NODE_ENV: 'test',
      // O app (PrismaClient) lê DATABASE_URL — aponta para o banco de teste
      DATABASE_URL: testEnv.TEST_DATABASE_URL ?? '',
    },
  },
})
