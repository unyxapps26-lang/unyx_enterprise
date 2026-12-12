// Quais telas cada segmento usa. O segmento é escolhido uma vez no cadastro e travado no banco
// (supabase/segment_lock.sql); aqui ele decide menu, busca, atalhos e acesso às rotas.
//
// Regra: tudo o que foi construído até 2026-12 nasceu para supermercado e fica ligado a ele.
// Uma tela só passa a valer para outro segmento quando for adaptada: acrescente o segmento
// na linha dela em ROUTE_SEGMENTS. Rota que não está na lista é só do supermercado.

import type { BusinessSegment } from "@/types/domain"

export const ALL_SEGMENTS: BusinessSegment[] = ["supermarket", "retail_store", "restaurant", "pharmacy", "other"]

/** Base comum: conta, empresa, equipe e configurações. Vale para todos os segmentos. */
const SHARED = ALL_SEGMENTS

const ROUTE_SEGMENTS: Array<[prefix: string, segments: BusinessSegment[]]> = [
  ["/app/profile", SHARED],
  ["/app/billing", SHARED],
  ["/app/platform", SHARED],
  ["/app/settings", SHARED],
  ["/app/branches", SHARED],
  ["/app/employees", SHARED],
  ["/app/users", SHARED],
]

const DEFAULT_SEGMENTS: BusinessSegment[] = ["supermarket"]

function segmentsForPath(pathname: string): BusinessSegment[] {
  // Início é de todos; o prefixo "/app" sozinho não libera as outras telas.
  if (pathname === "/app" || pathname === "/app/") return SHARED
  if (!pathname.startsWith("/app/")) return SHARED
  const match = ROUTE_SEGMENTS.filter(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)).sort(
    (a, b) => b[0].length - a[0].length
  )[0]
  return match ? match[1] : DEFAULT_SEGMENTS
}

/** Sem segmento conhecido (ainda carregando) não bloqueia, para não piscar a tela de bloqueio. */
export function isPathInSegment(segment: BusinessSegment | null | undefined, pathname: string) {
  if (!segment) return true
  return segmentsForPath(pathname).includes(segment)
}
