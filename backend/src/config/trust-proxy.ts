/**
 * Converte a env TRUST_PROXY no formato aceito pelo Fastify (`trustProxy`).
 *
 * - ausente / "false" → false (padrão: usa o IP da conexão; NÃO confia em X-Forwarded-For)
 * - "true"            → true  (confia em qualquer proxy; só use se a API NÃO é exposta direto)
 * - número ("1", "2")→ REJEITADO: o Fastify 5 ignora contagem de hops (fail-closed),
 *                        então usar IPs/CIDRs dos proxies é a única forma segura
 * - "10.0.0.0/8,127.0.0.1" → lista de IPs/CIDRs de proxies confiáveis
 *
 * O rate limiting por IP depende disso: atrás de um proxy reverso sem trustProxy,
 * todos os usuários aparecem com o IP do proxy; com `true` mal configurado, um
 * atacante forja X-Forwarded-For e escapa do limite.
 */
export function parseTrustProxy(raw: string | undefined): boolean | string[] {
  const v = raw?.trim()
  // Vazio ou "false": não confia em proxy
  if (!v || v.toLowerCase() === 'false') return false
  // "true": confia em qualquer proxy
  if (v.toLowerCase() === 'true') return true
  // Número de hops não é aceito
  if (/^\d+$/.test(v)) {
    throw new Error('TRUST_PROXY numérico não é suportado: informe IPs/CIDRs dos proxies (ex.: 10.0.0.0/8)')
  }
  // Lista de IPs/CIDRs confiáveis
  return v.split(',').map((s) => s.trim()).filter(Boolean)
}
