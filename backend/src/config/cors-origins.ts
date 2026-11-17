/**
 * Valida CORS_ORIGIN (lista separada por vírgula de origens confiáveis).
 *
 * - "*" é proibido (a API usa cookies com credentials);
 * - cada item deve ser uma origem pura (esquema + host[:porta]), sem caminho/query;
 * - em produção, apenas https (localhost é recusado também).
 *
 * Retorna as origens normalizadas (sem barra final) ou lança Error.
 */
export function parseCorsOrigins(raw: string, nodeEnv: string): string[] {
  const items = raw.split(',').map((s) => s.trim()).filter(Boolean)
  if (items.length === 0) throw new Error('CORS_ORIGIN vazio')

  return items.map((item) => {
    if (item.includes('*')) throw new Error(`CORS_ORIGIN não aceita curingas: "${item}"`)
    let url: URL
    try {
      url = new URL(item)
    } catch {
      throw new Error(`CORS_ORIGIN contém origem inválida: "${item}"`)
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`CORS_ORIGIN deve usar http(s): "${item}"`)
    }
    if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash || url.username) {
      throw new Error(`CORS_ORIGIN deve ser só a origem (sem caminho/query): "${item}"`)
    }
    if (nodeEnv === 'production') {
      if (url.protocol !== 'https:') throw new Error(`CORS_ORIGIN exige https em produção: "${item}"`)
      if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
        throw new Error(`CORS_ORIGIN não pode ser localhost em produção: "${item}"`)
      }
    }
    return url.origin
  })
}
