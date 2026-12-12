// Qual módulo do plano libera cada tela (plano_planos_modulos_cobranca.md, Fase 3).
// Telas sem módulo (Início, Plano e cobrança, Admin) nunca são bloqueadas.

const ROUTE_MODULES: Array<[prefix: string, module: string]> = [
  ["/app/dashboard", "unyx_ops"],
  ["/app/alerts", "unyx_ops"],
  ["/app/schedules", "unyx_ops"],
  ["/app/notes", "unyx_ops"],
  ["/app/forms", "unyx_ops"],
  ["/app/allocation", "unyx_allocation"],
  ["/app/operations", "unyx_allocation"],
  ["/app/checklists", "unyx_checklists"],
  ["/app/branches", "unyx_control"],
  ["/app/employees", "unyx_control"],
  ["/app/users", "unyx_control"],
  ["/app/staff", "unyx_control"],
  ["/app/customers", "unyx_customers"],
  ["/app/deliveries", "unyx_deliveries"],
  ["/app/reports", "unyx_insight"],
  ["/app/audit", "unyx_insight"],
  ["/app/imo", "unyx_insight"],
  ["/app/pos", "unyx_pos"],
  ["/app/stock", "unyx_pos"],
  ["/app/recipes", "unyx_pos"],
  ["/app/purchases", "unyx_pos"],
  ["/app/commercial", "unyx_pos"],
  ["/app/finance", "unyx_finance"],
  ["/app/comms", "unyx_comms"],
  ["/app/game", "unyx_game"],
  ["/app/academy", "unyx_academy"],
  ["/app/ai", "unyx_ai"],
]

export function moduleForPath(pathname: string): string | null {
  const match = ROUTE_MODULES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  return match ? match[1] : null
}

export interface EntitlementsLike {
  enforced: boolean
  legacy?: boolean
  modules: Array<{ key: string; enabled: boolean }>
}

/**
 * Mesma regra de has_module no banco: com a cobrança desligada tudo fica liberado;
 * módulo que não está na lista também (não bloqueia o que não foi cadastrado).
 */
export function isPathLocked(entitlements: EntitlementsLike | null | undefined, pathname: string) {
  if (!entitlements?.enforced || entitlements.legacy) return false
  const module = moduleForPath(pathname)
  if (!module) return false
  const entry = entitlements.modules.find((m) => m.key === module)
  return entry ? !entry.enabled : false
}

/** Plano mais barato que inclui o módulo (nível básico ou completo). */
export function cheapestPlanWithModule<P extends string>(
  module: string,
  planModules: Array<{ plan: P; module_key: string; level: string }>,
  plans: Array<{ plan: P; price_cents: number | null }>
): P | null {
  const allowed = new Set(
    planModules.filter((row) => row.module_key === module && (row.level === "basic" || row.level === "full")).map((row) => row.plan)
  )
  const sorted = [...plans].sort((a, b) => (a.price_cents ?? Infinity) - (b.price_cents ?? Infinity))
  return sorted.find((p) => allowed.has(p.plan))?.plan ?? null
}
