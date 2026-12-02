import { describe, expect, it } from "vitest"

import { paperSizeMm, pdfPlan, sheetImposition, sheetOptions } from "../posterPdf"

describe("poster PDF imposition", () => {
  it("fits 2 A5 posters on a landscape A4, slightly reduced for the printer margin", () => {
    const layout = sheetImposition(paperSizeMm("a5", "portrait"), "a4")!
    expect(layout.perSheet).toBe(2)
    expect(layout.sheetWidthMm).toBe(297)
    expect(layout.scale).toBeGreaterThanOrEqual(0.9)
    expect(layout.scale).toBeLessThan(1)
    expect(layout.cols * layout.cellWidthMm).toBeLessThanOrEqual(297 - 16 + 1e-9)
  })

  it("fits 4 A6 posters on A4 and 8 on A3", () => {
    expect(sheetImposition(paperSizeMm("a6", "portrait"), "a4")?.perSheet).toBe(4)
    expect(sheetImposition(paperSizeMm("a6", "portrait"), "a3")?.perSheet).toBe(8)
  })

  it("keeps an A4 poster on A4 with margin and refuses posters bigger than the sheet", () => {
    expect(sheetImposition(paperSizeMm("a4", "portrait"), "a4")?.perSheet).toBe(1)
    expect(sheetImposition(paperSizeMm("a3", "portrait"), "a4")).toBeNull()
    expect(sheetOptions(paperSizeMm("a2", "portrait"))).toEqual([])
  })

  it("centers the grid on the sheet", () => {
    const layout = sheetImposition(paperSizeMm("a6", "portrait"), "a4")!
    expect(layout.originXMm * 2 + layout.cols * layout.cellWidthMm).toBeCloseTo(layout.sheetWidthMm)
    expect(layout.originYMm * 2 + layout.rows * layout.cellHeightMm).toBeCloseTo(layout.sheetHeightMm)
  })

  it("plans copies and pages, filling the sheet with the current poster when asked", () => {
    expect(pdfPlan({ posters: 1, perSheet: 4, fillSheet: true })).toEqual({ copies: 4, pages: 1 })
    expect(pdfPlan({ posters: 1, perSheet: 4, fillSheet: false })).toEqual({ copies: 1, pages: 1 })
    expect(pdfPlan({ posters: 9, perSheet: 4, fillSheet: false })).toEqual({ copies: 9, pages: 3 })
    expect(pdfPlan({ posters: 3, perSheet: 1, fillSheet: false })).toEqual({ copies: 3, pages: 3 })
  })
})
