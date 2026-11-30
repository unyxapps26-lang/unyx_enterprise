import { describe, expect, it } from "vitest"

import { auditReason, describeChanges } from "./auditDetails"

describe("describeChanges", () => {
  it("mostra só o que mudou numa edição, sem campos técnicos", () => {
    const changes = describeChanges(
      { id: "1", name: "Ana", status: "active", updated_at: "x" },
      { id: "1", name: "Ana Paula", status: "active", updated_at: "y" }
    )
    expect(changes).toEqual([{ field: "name", label: "Nome", before: "Ana", after: "Ana Paula" }])
  })

  it("lista os campos preenchidos numa criação", () => {
    const changes = describeChanges(null, { name: "Caixa 1", active: true, notes: null })
    expect(changes.map((c) => `${c.label}=${c.after}`)).toEqual(["Nome=Caixa 1", "Ativo=Sim"])
  })

  it("devolve vazio sem dados", () => {
    expect(describeChanges(null, null)).toEqual([])
    expect(describeChanges("texto", 3)).toEqual([])
  })
})

describe("auditReason", () => {
  it("acha o motivo registrado", () => {
    expect(auditReason({ reason: " Sem escala " })).toBe("Sem escala")
    expect(auditReason({ note: "cortesia" })).toBe("cortesia")
    expect(auditReason({ days: 7 })).toBeNull()
    expect(auditReason(null)).toBeNull()
  })
})
