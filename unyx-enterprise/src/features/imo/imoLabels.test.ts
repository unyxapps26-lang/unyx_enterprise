import { describe, expect, it } from "vitest"

import type { ImoItem, ImoRequirement } from "@/services/imoApi"

import {
  filterItems,
  formatScore,
  groupByArea,
  isActionOverdue,
  nextActionStatuses,
  statusScore,
  statusTone,
  suggestedActionPriority,
} from "./imoLabels"

function requirement(partial: Partial<ImoRequirement>): ImoRequirement {
  return {
    id: "r",
    code: "C",
    dimension: "gestao",
    area: "Área",
    title: "Requisito",
    description: null,
    priority: "basic",
    applicability: "mandatory",
    critical: false,
    app_route: null,
    sort: 0,
    ...partial,
  }
}

function item(partial: Partial<ImoItem> & { req?: Partial<ImoRequirement> }): ImoItem {
  const { req, ...rest } = partial
  return {
    id: "i",
    assessment_id: "a",
    branch_id: "b",
    requirement_id: "r",
    applicability: "mandatory",
    status: null,
    notes: null,
    responsible: null,
    verified_on: null,
    evidence_paths: [],
    updated_at: "",
    requirement: requirement(req ?? {}),
    ...rest,
  }
}

describe("imoLabels", () => {
  it("uses the plan scores for each status", () => {
    expect(statusScore).toEqual({ not_implemented: 0, partial: 25, unproven: 50, proven: 75, monitored: 100 })
    expect(statusTone(null)).toBe("neutral")
    expect(statusTone("partial")).toBe("danger")
    expect(statusTone("unproven")).toBe("warning")
    expect(statusTone("proven")).toBe("success")
  })

  it("formats scores in pt-BR", () => {
    expect(formatScore(78.7)).toBe("78,7")
    expect(formatScore(null)).toBe("—")
    expect(formatScore(100)).toBe("100")
  })

  it("filters items: pending ignores not applicable, weak is 50 or less", () => {
    const list = [
      item({ id: "1" }),
      item({ id: "2", applicability: "not_applicable" }),
      item({ id: "3", status: "unproven" }),
      item({ id: "4", status: "proven", req: { critical: true } }),
    ]
    expect(filterItems(list, "pending").map((i) => i.id)).toEqual(["1"])
    expect(filterItems(list, "weak").map((i) => i.id)).toEqual(["3"])
    expect(filterItems(list, "critical").map((i) => i.id)).toEqual(["4"])
    expect(filterItems(list, "all")).toHaveLength(4)
  })

  it("groups by area keeping the matrix order", () => {
    const groups = groupByArea([
      item({ id: "1", req: { area: "A" } }),
      item({ id: "2", req: { area: "A" } }),
      item({ id: "3", req: { area: "B" } }),
    ])
    expect(groups.map((g) => [g.area, g.items.length])).toEqual([
      ["A", 2],
      ["B", 1],
    ])
  })

  it("suggests the action priority from the requirement", () => {
    expect(suggestedActionPriority(item({ req: { critical: true, priority: "indispensable" } }))).toBe("critical")
    expect(suggestedActionPriority(item({ req: { priority: "indispensable" } }))).toBe("high")
    expect(suggestedActionPriority(item({ req: { priority: "essential" } }))).toBe("medium")
    expect(suggestedActionPriority(item({}))).toBe("low")
  })

  it("follows the action flow and flags overdue actions", () => {
    expect(nextActionStatuses("in_progress")).toEqual(["awaiting_verification", "cancelled"])
    expect(nextActionStatuses("done")).toEqual([])
    expect(isActionOverdue({ status: "open", due_date: "2026-12-01" }, "2026-12-12")).toBe(true)
    expect(isActionOverdue({ status: "done", due_date: "2026-12-01" }, "2026-12-12")).toBe(false)
    expect(isActionOverdue({ status: "open", due_date: null }, "2026-12-12")).toBe(false)
  })
})
