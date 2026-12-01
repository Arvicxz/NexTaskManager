// Garante o Redis de desenvolvimento rodando no Docker antes do `pnpm dev`.
// Sobe o Docker Desktop se preciso (Windows), reaproveita o container existente
// ou cria um novo, e espera o Redis responder.
import { execSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// Nome do container, imagem e porta do Redis
const CONTAINER = 'nextask-redis'
const IMAGE = 'redis:7'
const PORT = 6379

// Pausa por alguns milissegundos
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Roda um comando e devolve a saída; null se falhar
function run(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return null
  }
}

// Repete a checagem a cada 2s até dar certo ou estourar o tempo
async function waitFor(check, timeoutMs, label) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (check()) return true
    await sleep(2000)
  }
  throw new Error(`Tempo esgotado aguardando ${label}`)
}

// Abre o Docker Desktop no Windows; false se não achar o executável
function startDockerDesktop() {
  if (process.platform !== 'win32') return false
  // Locais comuns de instalação do Docker Desktop
  const candidates = [
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'DockerDesktop', 'Docker Desktop.exe'),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe'),
  ]
  const exe = candidates.find(existsSync)
  if (!exe) return false
  // Inicia solto, sem prender este script
  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref()
  return true
}

// Fluxo principal: Docker pronto -> container rodando -> Redis respondendo
async function main() {
  // 1. Docker precisa estar instalado
  if (run('docker --version') === null) {
    throw new Error('Docker não encontrado. Instale o Docker Desktop.')
  }

  // 2. Se o Docker estiver parado, tenta abrir e espera até 3 min
  if (run('docker info') === null) {
    console.log('[redis] Docker parado — iniciando o Docker Desktop...')
    if (!startDockerDesktop()) throw new Error('Inicie o Docker manualmente e rode de novo.')
    await waitFor(() => run('docker info') !== null, 180_000, 'o Docker')
  }

  // 3. Verifica o container: rodando, parado ou inexistente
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

  // 4. Espera o Redis responder PONG (até 30s)
  await waitFor(() => run(`docker exec ${CONTAINER} redis-cli ping`) === 'PONG', 30_000, 'o Redis')
  console.log(`[redis] Pronto em localhost:${PORT}.`)
}

// Em caso de erro, mostra a mensagem e encerra com falha
main().catch((err) => {
  console.error(`[redis] ${err.message}`)
  process.exit(1)
})
