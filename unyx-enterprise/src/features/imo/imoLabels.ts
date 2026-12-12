// Rótulos e regras de tela do IMO (funções puras, testadas).

import type {
  ImoAction,
  ImoActionPriority,
  ImoActionStatus,
  ImoApplicability,
  ImoClassification,
  ImoDimension,
  ImoItem,
  ImoItemStatus,
  ImoPriority,
} from "@/services/imoApi"

export type Tone = "danger" | "warning" | "success" | "neutral"

export const dimensionLabel: Record<ImoDimension, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  processos: "Processos",
  recursos: "Recursos e infraestrutura",
  financeiro: "Financeiro",
  qualidade: "Qualidade",
  conformidade: "Conformidade e segurança",
}

export const DIMENSION_ORDER: ImoDimension[] = [
  "gestao",
  "pessoas",
  "processos",
  "recursos",
  "financeiro",
  "qualidade",
  "conformidade",
]

export const priorityLabel: Record<ImoPriority, string> = {
  basic: "Básico",
  essential: "Essencial",
  indispensable: "Indispensável",
}

export const priorityTone: Record<ImoPriority, Tone> = {
  basic: "neutral",
  essential: "warning",
  indispensable: "danger",
}

export const applicabilityLabel: Record<ImoApplicability, string> = {
  mandatory: "Obrigatório",
  conditional: "Condicional",
  recommended: "Recomendado",
  not_applicable: "Não se aplica",
}

/** Situação do requisito e a pontuação do plano (0–100). */
export const STATUS_OPTIONS: Array<{ value: ImoItemStatus; label: string; score: number }> = [
  { value: "not_implemented", label: "Não implementado", score: 0 },
  { value: "partial", label: "Implementado parcialmente", score: 25 },
  { value: "unproven", label: "Implementado, sem comprovação suficiente", score: 50 },
  { value: "proven", label: "Implementado e comprovado", score: 75 },
  { value: "monitored", label: "Implementado, comprovado e monitorado", score: 100 },
]

export const statusLabel = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label])) as Record<ImoItemStatus, string>
export const statusScore = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.score])) as Record<ImoItemStatus, number>

export function statusTone(status: ImoItemStatus | null): Tone {
  if (!status) return "neutral"
  const score = statusScore[status]
  if (score <= 25) return "danger"
  if (score <= 50) return "warning"
  return "success"
}

export const classificationLabel: Record<ImoClassification, string> = {
  critical: "Crítico",
  low: "Baixo",
  developing: "Em desenvolvimento",
  controlled: "Controlado",
  high: "Alto desempenho",
}

export const classificationTone: Record<ImoClassification, Tone> = {
  critical: "danger",
  low: "danger",
  developing: "warning",
  controlled: "success",
  high: "success",
}

export const actionStatusLabel: Record<ImoActionStatus, string> = {
  open: "Aberta",
  planned: "Planejada",
  in_progress: "Em andamento",
  awaiting_verification: "Aguardando verificação",
  done: "Concluída",
  cancelled: "Cancelada",
}

export const actionStatusTone: Record<ImoActionStatus, Tone> = {
  open: "warning",
  planned: "neutral",
  in_progress: "neutral",
  awaiting_verification: "warning",
  done: "success",
  cancelled: "neutral",
}

export const actionPriorityLabel: Record<ImoActionPriority, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  critical: "Crítica",
}

export const actionPriorityTone: Record<ImoActionPriority, Tone> = {
  low: "neutral",
  medium: "neutral",
  high: "warning",
  critical: "danger",
}

/** Ações ainda abertas (contam como pendência). */
export function isActionOpen(action: Pick<ImoAction, "status">) {
  return action.status !== "done" && action.status !== "cancelled"
}

/** Prazo vencido: ação aberta com data anterior a hoje (data local AAAA-MM-DD). */
export function isActionOverdue(action: Pick<ImoAction, "status" | "due_date">, today: string) {
  return isActionOpen(action) && Boolean(action.due_date) && (action.due_date as string) < today
}

/** Próximos estados permitidos a partir do atual (o banco confere evidência e verificação). */
export function nextActionStatuses(status: ImoActionStatus): ImoActionStatus[] {
  switch (status) {
    case "open":
      return ["planned", "in_progress", "cancelled"]
    case "planned":
      return ["in_progress", "cancelled"]
    case "in_progress":
      return ["awaiting_verification", "cancelled"]
    case "awaiting_verification":
      return ["in_progress"]
    default:
      return []
  }
}

/** Prioridade sugerida para a ação criada a partir de um requisito. */
export function suggestedActionPriority(item: Pick<ImoItem, "requirement">): ImoActionPriority {
  if (item.requirement.critical) return "critical"
  if (item.requirement.priority === "indispensable") return "high"
  if (item.requirement.priority === "essential") return "medium"
  return "low"
}

/** Agrupa itens por área, mantendo a ordem da matriz. */
export function groupByArea<T extends Pick<ImoItem, "requirement">>(items: T[]) {
  const groups: Array<{ area: string; items: T[] }> = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.area === item.requirement.area) last.items.push(item)
    else groups.push({ area: item.requirement.area, items: [item] })
  }
  return groups
}

export type ItemFilter = "all" | "pending" | "critical" | "weak"

/** Filtro da lista de requisitos de uma avaliação. */
export function filterItems<T extends Pick<ImoItem, "status" | "applicability" | "requirement">>(items: T[], filter: ItemFilter) {
  switch (filter) {
    case "pending":
      return items.filter((i) => i.applicability !== "not_applicable" && !i.status)
    case "critical":
      return items.filter((i) => i.requirement.critical)
    case "weak":
      return items.filter((i) => i.applicability !== "not_applicable" && i.status && statusScore[i.status] <= 50)
    default:
      return items
  }
}

export function formatScore(score: number | null | undefined) {
  return score == null ? "—" : String(Math.round(Number(score) * 10) / 10).replace(".", ",")
}
