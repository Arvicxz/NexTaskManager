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
  // Separa a lista e remove itens vazios
  const items = raw.split(',').map((s) => s.trim()).filter(Boolean)
  if (items.length === 0) throw new Error('CORS_ORIGIN vazio')

  // Valida cada origem
  return items.map((item) => {
    if (item.includes('*')) throw new Error(`CORS_ORIGIN não aceita curingas: "${item}"`)
    let url: URL
    // Precisa ser uma URL válida
    try {
      url = new URL(item)
    } catch {
      throw new Error(`CORS_ORIGIN contém origem inválida: "${item}"`)
    }
    // Só http ou https
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`CORS_ORIGIN deve usar http(s): "${item}"`)
    }
    // Sem caminho, query, hash ou usuário
    if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash || url.username) {
      throw new Error(`CORS_ORIGIN deve ser só a origem (sem caminho/query): "${item}"`)
    }
    // Regras extras de produção
    if (nodeEnv === 'production') {
      if (url.protocol !== 'https:') throw new Error(`CORS_ORIGIN exige https em produção: "${item}"`)
      if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
        throw new Error(`CORS_ORIGIN não pode ser localhost em produção: "${item}"`)
      }
    }
    // Devolve a origem normalizada
    return url.origin
  })
}
