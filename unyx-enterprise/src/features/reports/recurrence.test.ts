import { describe, expect, it } from "vitest"

import { computeRecurrence, type RecurrenceEvent } from "./recurrence"

const ev = (employee_id: string, event_type: string, day: number, name = employee_id): RecurrenceEvent => ({
  employee_id,
  event_type,
  event_time: `2026-11-${String(day).padStart(2, "0")}T12:00:00`,
  employees: { name, sectors: { name: "Caixa" } },
  branches: { name: "Centro" },
})

describe("computeRecurrence", () => {
  it("conta só faltas, atrasos e ocorrências", () => {
    const rows = computeRecurrence([ev("a", "atraso_detectado", 1), ev("a", "entrada_confirmada", 1)], [])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ delays: 1, total: 1, days: 1, trend: "new", recurrent: false })
  })

  it("é reincidente com problemas em 2 dias ou nos dois períodos", () => {
    const rows = computeRecurrence(
      [ev("a", "atraso_detectado", 1), ev("a", "falta_detectada", 3), ev("b", "ocorrencia_registrada", 2)],
      [ev("b", "atraso_detectado", 20)]
    )
    const a = rows.find((r) => r.employeeId === "a")!
    const b = rows.find((r) => r.employeeId === "b")!
    expect(a).toMatchObject({ absences: 1, delays: 1, days: 2, recurrent: true, trend: "new" })
    expect(b).toMatchObject({ occurrences: 1, previous: 1, recurrent: true, trend: "same" })
  })

  it("mostra a tendência e ordena reincidentes primeiro", () => {
    const rows = computeRecurrence(
      [ev("x", "atraso_detectado", 5), ev("y", "atraso_detectado", 5), ev("y", "atraso_detectado", 6)],
      [ev("y", "atraso_detectado", 25), ev("y", "atraso_detectado", 26), ev("y", "atraso_detectado", 27)]
    )
    expect(rows.map((r) => r.employeeId)).toEqual(["y", "x"])
    expect(rows[0].trend).toBe("down")
  })
})
