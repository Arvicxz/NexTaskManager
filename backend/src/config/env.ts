import { z } from 'zod'

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET deve ter no mínimo 32 caracteres'),
  PORT: z.coerce.number().default(3333),
  // Expiração da sessão: por inatividade (min) e absoluta desde o login (h)
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).default(12),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().min(1),
  // Proxies confiáveis (ver config/trust-proxy.ts): false | true | lista de IPs/CIDRs
  TRUST_PROXY: z.string().optional(),
  // Email via Resend (opcional): sem RESEND_API_KEY a recuperação é assistida por ADMIN
  RESEND_API_KEY: z.string().min(1).optional(),
  // Recusa senhas vazadas via Have I Been Pwned (k-anonymity; fail-open). Desligado em testes.
  PASSWORD_BREACH_CHECK: z.enum(['true', 'false']).default('true'),
  MAIL_FROM: z.string().min(3).default('NexTask <onboarding@resend.dev>'),
})

const parsed = EnvSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
