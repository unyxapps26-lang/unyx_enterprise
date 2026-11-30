import { describe, expect, it } from "vitest"

import { parseDecimal } from "./helpers"

describe("parseDecimal", () => {
  it("entende o formato brasileiro", () => {
    expect(parseDecimal("1.234,56")).toBe(1234.56)
    expect(parseDecimal("12,5")).toBe(12.5)
  })

  it("entende ponto decimal sem vírgula", () => {
    expect(parseDecimal("1234.56")).toBe(1234.56)
    expect(parseDecimal(" 10 ")).toBe(10)
  })

  it("devolve NaN para vazio ou texto", () => {
    expect(Number.isNaN(parseDecimal(""))).toBe(true)
    expect(Number.isNaN(parseDecimal("abc"))).toBe(true)
  })
})
