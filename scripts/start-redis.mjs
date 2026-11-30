// Garante o Redis de desenvolvimento rodando no Docker antes do `pnpm dev`.
// Sobe o Docker Desktop se preciso (Windows), reaproveita o container existente
// ou cria um novo, e espera o Redis responder.
import { execSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const CONTAINER = 'nextask-redis'
const IMAGE = 'redis:7'
const PORT = 6379

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function run(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return null
  }
}

async function waitFor(check, timeoutMs, label) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (check()) return true
    await sleep(2000)
  }
  throw new Error(`Tempo esgotado aguardando ${label}`)
}

function startDockerDesktop() {
  if (process.platform !== 'win32') return false
  const candidates = [
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'DockerDesktop', 'Docker Desktop.exe'),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe'),
  ]
  const exe = candidates.find(existsSync)
  if (!exe) return false
  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref()
  return true
}

async function main() {
  if (run('docker --version') === null) {
    throw new Error('Docker não encontrado. Instale o Docker Desktop.')
  }

  if (run('docker info') === null) {
    console.log('[redis] Docker parado — iniciando o Docker Desktop...')
    if (!startDockerDesktop()) throw new Error('Inicie o Docker manualmente e rode de novo.')
    await waitFor(() => run('docker info') !== null, 180_000, 'o Docker')
  }

  const state = run(`docker inspect -f "{{.State.Running}}" ${CONTAINER}`)
  if (state === 'true') {
    console.log(`[redis] Container ${CONTAINER} já está rodando.`)
  } else if (state === 'false') {
    console.log(`[redis] Iniciando container ${CONTAINER}...`)
    execSync(`docker start ${CONTAINER}`, { stdio: 'ignore' })
  } else {
    console.log(`[redis] Criando container ${CONTAINER} (${IMAGE})...`)
    execSync(`docker run -d --name ${CONTAINER} -p ${PORT}:6379 ${IMAGE}`, { stdio: 'inherit' })
  }

  await waitFor(() => run(`docker exec ${CONTAINER} redis-cli ping`) === 'PONG', 30_000, 'o Redis')
  console.log(`[redis] Pronto em localhost:${PORT}.`)
}

main().catch((err) => {
  console.error(`[redis] ${err.message}`)
  process.exit(1)
})
