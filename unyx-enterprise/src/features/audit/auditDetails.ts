// Transforma old_value/new_value da auditoria em linhas legíveis.

const IGNORED = new Set(["id", "organization_id", "created_at", "updated_at", "created_by", "user_profiles", "branches"])

const FIELD_LABELS: Record<string, string> = {
  name: "Nome",
  status: "Situação",
  role: "Papel",
  active: "Ativo",
  branch_id: "Filial",
  sector_id: "Setor",
  plan: "Plano",
  reason: "Motivo",
  note: "Observação",
  notes: "Observações",
  amount: "Valor",
  amount_cents: "Valor (centavos)",
  days: "Dias",
  module: "Módulo",
  granted: "Liberado",
  start_time: "Entrada",
  end_time: "Saída",
  break_start: "Início do intervalo",
  break_end: "Fim do intervalo",
  work_date: "Data",
  event_type: "Evento",
  requested_event: "Evento solicitado",
  credit_limit: "Limite de crédito",
  price: "Preço",
  email: "E-mail",
  phone: "Telefone",
}

export function fieldLabel(key: string) {
  return FIELD_LABELS[key] ?? key.replace(/_/g, " ")
}

export function formatValue(value: unknown): string {
  if (value == null || value === "") return "—"
  if (typeof value === "boolean") return value ? "Sim" : "Não"
  if (typeof value === "number") return value.toLocaleString("pt-BR")
  if (typeof value === "string") return value.length > 120 ? `${value.slice(0, 117)}...` : value
  if (Array.isArray(value)) return value.length ? value.map(formatValue).join(", ") : "—"
  const text = JSON.stringify(value)
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

export interface AuditChange {
  field: string
  label: string
  before: string | null
  after: string
}

/**
 * Com antes e depois: só os campos que mudaram. Só depois (criação, ação): os campos
 * preenchidos. Ignora ids e datas técnicas.
 */
export function describeChanges(oldValue: unknown, newValue: unknown): AuditChange[] {
  const before = asRecord(oldValue)
  const after = asRecord(newValue)
  if (!after && !before) return []
  const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])).filter(
    (key) => !IGNORED.has(key)
  )
  const changes: AuditChange[] = []
  for (const key of keys) {
    const a = after?.[key]
    const b = before?.[key]
    if (before && after) {
      if (JSON.stringify(a) === JSON.stringify(b)) continue
      changes.push({ field: key, label: fieldLabel(key), before: formatValue(b), after: formatValue(a) })
    } else if (after) {
      if (a == null || a === "") continue
      changes.push({ field: key, label: fieldLabel(key), before: null, after: formatValue(a) })
    } else {
      changes.push({ field: key, label: fieldLabel(key), before: formatValue(b), after: "—" })
    }
  }
  return changes
}

/** Motivo ou observação registrada na ação, quando houver. */
export function auditReason(newValue: unknown): string | null {
  const record = asRecord(newValue)
  if (!record) return null
  for (const key of ["reason", "note", "review_note", "notes", "status_reason"]) {
    const value = record[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return null
}
