import { describe, expect, it } from "vitest"

import type { OperationalNote } from "@/types/domain"
import { knownCategories, matchesSearch, notePermissions, sortNotes } from "./noteUtils"

const NOW = new Date("2026-11-30T15:00:00Z").getTime()

function note(values: Partial<OperationalNote>): OperationalNote {
  return {
    id: values.id ?? "n",
    organization_id: "o",
    branch_id: "b1",
    sector_id: null,
    created_by: null,
    title: "Anotação",
    content: "",
    category: null,
    priority: "normal",
    status: "open",
    due_at: null,
    resolved_at: null,
    active: true,
    created_at: "2026-11-30T10:00:00Z",
    updated_at: "2026-11-30T10:00:00Z",
    ...values,
  }
}

describe("notePermissions", () => {
  it("operador mexe só na própria filial e não exclui", () => {
    const operator = notePermissions({ role: "operator", branch_id: "b1" })
    expect(operator.canCreate).toBe(true)
    expect(operator.canWrite({ branch_id: "b1" })).toBe(true)
    expect(operator.canWrite({ branch_id: "b2" })).toBe(false)
    expect(operator.canWrite({ branch_id: null })).toBe(false)
    expect(operator.canDelete({ branch_id: "b1" })).toBe(false)
  })

  it("supervisor exclui na própria filial; admin em todas", () => {
    expect(notePermissions({ role: "supervisor", branch_id: "b1" }).canDelete({ branch_id: "b1" })).toBe(true)
    expect(notePermissions({ role: "supervisor", branch_id: "b1" }).canDelete({ branch_id: "b2" })).toBe(false)
    expect(notePermissions({ role: "admin", branch_id: null }).canDelete({ branch_id: "b2" })).toBe(true)
  })

  it("colaborador sem papel de fiscal não cria", () => {
    expect(notePermissions({ role: "employee", branch_id: "b1" }).canCreate).toBe(false)
  })
})

describe("sortNotes", () => {
  it("atrasadas primeiro, depois urgência, depois prazo mais próximo", () => {
    const sorted = sortNotes(
      [
        note({ id: "normal" }),
        note({ id: "urgent", priority: "urgent" }),
        note({ id: "late", due_at: "2026-11-30T14:00:00Z" }),
        note({ id: "soon", due_at: "2026-11-30T16:00:00Z" }),
      ],
      NOW
    )
    expect(sorted.map((item) => item.id)).toEqual(["late", "urgent", "soon", "normal"])
  })
})

describe("busca e categorias", () => {
  it("busca ignora acento", () => {
    expect(matchesSearch(note({ title: "Ocorrência no caixa 3" }), "ocorrencia")).toBe(true)
  })

  it("categorias sem repetir variações", () => {
    expect(
      knownCategories([note({ category: "Caixa" }), note({ category: "caixa " }), note({ category: "Ruptura" })])
    ).toEqual(["Caixa", "Ruptura"])
  })
})
