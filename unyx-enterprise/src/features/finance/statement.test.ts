import { describe, expect, it } from "vitest"

import { parseStatementText } from "./statement"

describe("parseStatementText", () => {
  it("lê data BR, descrição e valor com vírgula", () => {
    const { rows, errors } = parseStatementText("05/11/2026;PIX recebido Maria;150,00\n06/11/2026;Tarifa;-12,90")
    expect(errors).toEqual([])
    expect(rows).toEqual([
      { line_date: "2026-11-05", description: "PIX recebido Maria", amount: 150 },
      { line_date: "2026-11-06", description: "Tarifa", amount: -12.9 },
    ])
  })

  it("aceita TAB (colado de planilha), data ISO e R$", () => {
    const { rows } = parseStatementText("2026-11-07\tDepósito\tR$ 1.200,50")
    expect(rows[0]).toEqual({ line_date: "2026-11-07", description: "Depósito", amount: 1200.5 })
  })

  it("aceita só data e valor", () => {
    expect(parseStatementText("07/11/2026;80").rows[0]).toEqual({ line_date: "2026-11-07", description: null, amount: 80 })
  })

  it("aponta as linhas inválidas e ignora linhas em branco", () => {
    const { rows, errors } = parseStatementText("ontem;x;10\n\n07/11/2026;y;abc\n07/11/2026;z;0\n07/11/2026;ok;5")
    expect(errors).toEqual([1, 2, 3])
    expect(rows).toHaveLength(1)
  })
})
