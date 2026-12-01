import { z } from 'zod'
import { parseCorsOrigins } from './cors-origins.js'

// Esquema das variáveis de ambiente (validado na inicialização)
const EnvSchema = z.object({
  // Conexões com Postgres e Redis
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  // Segredo que assina o cookie de sessão
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET deve ter no mínimo 32 caracteres'),
  PORT: z.coerce.number().default(3333),
  // Expiração da sessão: por inatividade (min) e absoluta desde o login (h)
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).default(12),
  // Ambiente de execução
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Origens permitidas no CORS (separadas por vírgula)
  CORS_ORIGIN: z.string().min(1),
  // Proxies confiáveis (ver config/trust-proxy.ts): false | true | lista de IPs/CIDRs
  TRUST_PROXY: z.string().optional(),
  // Email via Resend (opcional): sem RESEND_API_KEY a recuperação é assistida por ADMIN
  RESEND_API_KEY: z.string().min(1).optional(),
  // Recusa senhas vazadas via Have I Been Pwned (k-anonymity; fail-open). Desligado em testes.
  PASSWORD_BREACH_CHECK: z.enum(['true', 'false']).default('true'),
  // Remetente dos emails
  MAIL_FROM: z.string().min(3).default('NexTask <onboarding@resend.dev>'),
// Validações que dependem de mais de uma variável
}).transform((v, ctx) => {
  // Converte e valida CORS_ORIGIN
  let corsOrigins: string[] = []
  try {
    corsOrigins = parseCorsOrigins(v.CORS_ORIGIN, v.NODE_ENV)
  } catch (e) {
    ctx.addIssue({ code: 'custom', path: ['CORS_ORIGIN'], message: (e as Error).message })
    return z.NEVER
  }
  // Em produção a API só atende HTTPS: exige proxy confiável para ler X-Forwarded-Proto
  if (v.NODE_ENV === 'production' && (!v.TRUST_PROXY || v.TRUST_PROXY.trim().toLowerCase() === 'false')) {
    ctx.addIssue({
      code: 'custom',
      path: ['TRUST_PROXY'],
      message: 'obrigatório em produção (IPs/CIDRs do proxy TLS) para o cookie Secure e a exigência de HTTPS',
    })
    return z.NEVER
  }
  // Devolve as envs com a lista de origens já pronta
  return { ...v, CORS_ORIGINS: corsOrigins }
})

// Valida process.env
const parsed = EnvSchema.safeParse(process.env)

// Envs inválidas: mostra os erros e encerra o processo
if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

/** Envs validadas e tipadas para o resto da aplicação. */
export const env = parsed.data
