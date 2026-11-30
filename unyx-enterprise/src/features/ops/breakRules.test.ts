import { describe, expect, it } from "vitest"

import { currentPeak, evaluateBreakRules, isResponsibleRole, needsCashCount, parsePeakWindows } from "./breakRules"

const m = (h: number, min = 0) => h * 60 + min

describe("parsePeakWindows", () => {
  it("lê várias janelas", () => {
    const w = parsePeakWindows("11:30-14:00, 18:00 - 20:00")
    expect(w?.map((x) => x.label)).toEqual(["11:30–14:00", "18:00–20:00"])
  })

  it("vazio = sem pico; inválido = null", () => {
    expect(parsePeakWindows("")).toEqual([])
    expect(parsePeakWindows(null)).toEqual([])
    expect(parsePeakWindows("11h-14h")).toBeNull()
    expect(parsePeakWindows("25:00-26:00")).toBeNull()
    expect(parsePeakWindows("10:00-10:00")).toBeNull()
  })

  it("acha a janela atual, inclusive passando da meia-noite", () => {
    const w = parsePeakWindows("11:30-14:00, 22:00-02:00")!
    expect(currentPeak(w, m(12))?.label).toBe("11:30–14:00")
    expect(currentPeak(w, m(14))).toBeNull()
    expect(currentPeak(w, m(23))?.label).toBe("22:00–02:00")
    expect(currentPeak(w, m(1))?.label).toBe("22:00–02:00")
  })
})

describe("evaluateBreakRules", () => {
  const base = { nowMinutes: m(12), postType: "cashier", postName: "Caixa 1", freeToCover: 0 }

  it("nada com as regras desligadas", () => {
    expect(evaluateBreakRules({ ...base, settings: {} })).toEqual([])
    expect(evaluateBreakRules({ ...base, settings: null })).toEqual([])
  })

  it("aplica pico, cobertura e sangria quando ligadas", () => {
    const checks = evaluateBreakRules({
      ...base,
      settings: {
        block_break_on_peak_hours: true,
        peak_windows: "11:30-14:00",
        require_coverage_before_break: true,
        require_cashier_cash_count: true,
      },
    })
    expect(checks.map((c) => c.kind)).toEqual(["peak", "coverage", "cash_count"])
  })

  it("sem pico agora, com alguém livre e fora do caixa: libera direto", () => {
    expect(
      evaluateBreakRules({
        nowMinutes: m(16),
        postType: "counter",
        postName: "Balcão",
        freeToCover: 2,
        settings: { block_break_on_peak_hours: true, peak_windows: "11:30-14:00", require_coverage_before_break: true, require_cashier_cash_count: true },
      })
    ).toEqual([])
  })
})

describe("auxiliares", () => {
  it("reconhece cargos responsáveis sem acento", () => {
    expect(isResponsibleRole("Gerente de loja")).toBe(true)
    expect(isResponsibleRole("Farmacêutica")).toBe(true)
    expect(isResponsibleRole("Responsável técnico")).toBe(true)
    expect(isResponsibleRole("Operador de caixa")).toBe(false)
    expect(isResponsibleRole(null)).toBe(false)
  })

  it("pede sangria a partir do valor configurado", () => {
    expect(needsCashCount(800, 500)).toBe(true)
    expect(needsCashCount(300, 500)).toBe(false)
    expect(needsCashCount(800, 0)).toBe(false)
  })
})
