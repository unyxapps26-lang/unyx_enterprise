// Reincidência por colaborador: faltas, atrasos e ocorrências no período, comparados ao
// período anterior de mesmo tamanho.

export const ISSUE_TYPES = ["falta_detectada", "atraso_detectado", "ocorrencia_registrada"] as const

export interface RecurrenceEvent {
  employee_id: string
  event_type: string
  event_time: string
  employees?: { name?: string | null; sectors?: { name?: string | null } | null } | null
  branches?: { name?: string | null } | null
}

export interface RecurrenceRow {
  employeeId: string
  name: string
  branch: string
  sector: string
  absences: number
  delays: number
  occurrences: number
  total: number
  /** Dias diferentes com algum problema no período. */
  days: number
  previous: number
  trend: "up" | "down" | "same" | "new"
  /** 2 ou mais dias com problema no período, ou problema nos dois períodos. */
  recurrent: boolean
}

function dayKey(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const isIssue = (type: string) => (ISSUE_TYPES as readonly string[]).includes(type)

export function computeRecurrence(current: RecurrenceEvent[], previous: RecurrenceEvent[]): RecurrenceRow[] {
  const prevCount = new Map<string, number>()
  for (const e of previous) {
    if (isIssue(e.event_type)) prevCount.set(e.employee_id, (prevCount.get(e.employee_id) ?? 0) + 1)
  }

  const rows = new Map<string, RecurrenceRow & { daySet: Set<string> }>()
  for (const e of current) {
    if (!isIssue(e.event_type)) continue
    let row = rows.get(e.employee_id)
    if (!row) {
      row = {
        employeeId: e.employee_id,
        name: e.employees?.name ?? "Desconhecido",
        branch: e.branches?.name ?? "-",
        sector: e.employees?.sectors?.name ?? "Sem setor",
        absences: 0,
        delays: 0,
        occurrences: 0,
        total: 0,
        days: 0,
        previous: 0,
        trend: "new",
        recurrent: false,
        daySet: new Set(),
      }
      rows.set(e.employee_id, row)
    }
    if (e.event_type === "falta_detectada") row.absences += 1
    else if (e.event_type === "atraso_detectado") row.delays += 1
    else row.occurrences += 1
    row.total += 1
    row.daySet.add(dayKey(e.event_time))
  }

  return Array.from(rows.values())
    .map(({ daySet, ...row }) => {
      const prev = prevCount.get(row.employeeId) ?? 0
      return {
        ...row,
        days: daySet.size,
        previous: prev,
        trend: prev === 0 ? "new" : row.total > prev ? "up" : row.total < prev ? "down" : "same",
        recurrent: daySet.size >= 2 || prev > 0,
      } satisfies RecurrenceRow
    })
    .sort((a, b) => Number(b.recurrent) - Number(a.recurrent) || b.total - a.total || a.name.localeCompare(b.name, "pt-BR"))
}
