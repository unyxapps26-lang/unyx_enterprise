import { describe, expect, it } from "vitest"

import { cmvTone, consumptionGapPct, dishMargin, grossQuantity, recipeCost } from "./recipeMath"

describe("recipeMath", () => {
  it("matches the database portion cost (same case as the SQL test)", () => {
    // 0,300 kg de carne a R$ 40 com 10% de perda + 2 pães a R$ 1,50, rende 2 porções.
    const cost = recipeCost(
      [
        { quantity: 0.3, waste_pct: 10, unit_cost: 40 },
        { quantity: 2, waste_pct: 0, unit_cost: 1.5 },
      ],
      2
    )
    expect(cost.total).toBeCloseTo(16.2)
    expect(cost.portion).toBeCloseTo(8.1)
    expect(cost.missingCosts).toBe(0)
  })

  it("counts ingredients without cost and guards zero yield", () => {
    const cost = recipeCost([{ quantity: 1, waste_pct: 0, unit_cost: null }], 0)
    expect(cost.missingCosts).toBe(1)
    expect(cost.portion).toBe(0)
    expect(grossQuantity(1, 25)).toBeCloseTo(1.25)
  })

  it("computes margin, CMV and its band", () => {
    const result = dishMargin(30, 8.1)
    expect(result.margin).toBeCloseTo(21.9)
    expect(result.cmvPct).toBeCloseTo(27)
    expect(cmvTone(result.cmvPct)).toBe("success")
    expect(cmvTone(35)).toBe("warning")
    expect(cmvTone(55)).toBe("danger")
    expect(dishMargin(0, 5).cmvPct).toBeNull()
  })

  it("compares actual with planned consumption", () => {
    expect(consumptionGapPct(0.495, 0.695)).toBeCloseTo(40.4, 1)
    expect(consumptionGapPct(0, 1)).toBeNull()
  })
})
