import { useCallback } from "react"

import { evaluateBreakRules } from "@/features/ops/breakRules"
import {
  useOperationalPosts,
  useOperationalSettings,
  useOperationalStatuses,
  usePostAllocations,
  useRecordOperationalEvent,
} from "@/hooks/useUnyxData"
import type { OperationalBreakType, PostAllocation } from "@/types/domain"

// Quem está trabalhando e pode cobrir um posto.
const WORKING = new Set(["trabalhando", "voltou", "apoio_operacional"])

const BREAK_LABEL: Record<OperationalBreakType, string> = {
  intervalo: "intervalo",
  cafe_manha: "café",
  cafe_tarde: "café",
}

/**
 * Antes de liberar um intervalo/café AGORA, aplica as regras de Configurações > Operação:
 * horário de pico, cobertura do posto e sangria do caixa. Pergunta se deve liberar mesmo
 * assim; a sangria confirmada vira um evento "Sangria confirmada".
 * Devolve uma observação para gravar no intervalo, ou null se o usuário desistiu.
 */
export function useBreakRuleCheck(branchId: string | null) {
  const settings = useOperationalSettings(branchId)
  const posts = useOperationalPosts(branchId)
  const allocations = usePostAllocations(branchId)
  const statuses = useOperationalStatuses()
  const recordEvent = useRecordOperationalEvent()

  return useCallback(
    async (allocation: PostAllocation, breakType: OperationalBreakType): Promise<{ note: string } | null> => {
      const post = (posts.data ?? []).find((p) => p.id === allocation.post_id)
      const allocatedSchedules = new Set(
        (allocations.data ?? []).filter((a) => !a.ended_at).map((a) => a.schedule_id).filter(Boolean)
      )
      const freeToCover = (statuses.data ?? []).filter(
        (s) =>
          s.branch_id === allocation.branch_id &&
          s.employee_id !== allocation.employee_id &&
          WORKING.has(s.current_status) &&
          !(s.schedule_id && allocatedSchedules.has(s.schedule_id))
      ).length
      const now = new Date()
      const checks = evaluateBreakRules({
        settings: settings.data,
        nowMinutes: now.getHours() * 60 + now.getMinutes(),
        postType: post?.type,
        postName: post?.name,
        freeToCover,
      })
      if (checks.length === 0) return { note: "" }

      const cashCheck = checks.find((c) => c.kind === "cash_count")
      const others = checks.filter((c) => c.kind !== "cash_count")
      const label = BREAK_LABEL[breakType]

      if (others.length > 0) {
        const ok = window.confirm(
          `Regras da operação para liberar o ${label}:\n\n• ${others.map((c) => c.message).join("\n• ")}\n\nLiberar mesmo assim?`
        )
        if (!ok) return null
      }
      if (cashCheck) {
        const ok = window.confirm(`${cashCheck.message}\n\nA sangria já foi feita? (OK = sim, registrar e liberar)`)
        if (!ok) return null
        if (allocation.schedule_id) {
          await recordEvent.mutateAsync({
            branch_id: allocation.branch_id,
            employee_id: allocation.employee_id,
            schedule_id: allocation.schedule_id,
            event_type: "sangria_confirmada",
            notes: `Sangria confirmada antes do ${label}${post?.name ? ` (${post.name})` : ""}.`,
          })
        }
      }
      const overridden = others.map((c) => (c.kind === "peak" ? "horário de pico" : "sem cobertura"))
      return { note: overridden.length ? ` Liberado com aviso: ${overridden.join(", ")}.` : "" }
    },
    [allocations.data, posts.data, recordEvent, settings.data, statuses.data]
  )
}
