import { useQuery } from "@tanstack/react-query"

import { useAuth } from "@/app/providers/auth-context"
import type { ReportScope } from "@/services/reportsApi"
import { useAppStore } from "@/store/useAppStore"

export interface ReportPeriod {
  from: string
  to: string
}

/**
 * Busca de relatório pelo período e pela filial escolhida no topo do app.
 * Ao trocar o período, mantém os números anteriores na tela até os novos chegarem.
 */
export function useReportQuery<T>(
  name: string,
  period: ReportPeriod | null,
  load: (scope: ReportScope) => Promise<T>,
  options: { enabled?: boolean } = {}
) {
  const { profile } = useAuth()
  const branchId = useAppStore((state) => state.selectedBranchId)
  const organizationId = profile?.organization_id ?? ""

  return useQuery({
    queryKey: ["report", name, organizationId, branchId, period?.from ?? null, period?.to ?? null],
    queryFn: () =>
      load({
        organizationId,
        branchId: branchId ?? null,
        from: period?.from ?? "",
        to: period?.to ?? "",
      }),
    enabled: Boolean(organizationId) && options.enabled !== false,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  })
}
