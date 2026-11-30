import { describe, expect, it } from "vitest"

import { priceFor } from "./pricing"

const prices = [
  { product_id: "p1", price_table_id: "atacado", min_quantity: 1, price: 9 },
  { product_id: "p1", price_table_id: "atacado", min_quantity: 12, price: 8 },
  { product_id: "p1", price_table_id: "atacado", min_quantity: 48, price: 7.5 },
  { product_id: "p2", price_table_id: "atacado", min_quantity: 1, price: 3 },
]

describe("priceFor", () => {
  it("sem tabela usa o preço do cadastro", () => {
    expect(priceFor(10, prices, "p1", null, 100)).toBe(10)
  })

  it("escolhe a maior faixa atingida", () => {
    expect(priceFor(10, prices, "p1", "atacado", 1)).toBe(9)
    expect(priceFor(10, prices, "p1", "atacado", 12)).toBe(8)
    expect(priceFor(10, prices, "p1", "atacado", 47)).toBe(8)
    expect(priceFor(10, prices, "p1", "atacado", 48)).toBe(7.5)
  })

  it("volta ao cadastro quando o produto não está na tabela ou a faixa não é atingida", () => {
    expect(priceFor(10, prices, "p3", "atacado", 5)).toBe(10)
    expect(priceFor(10, [{ product_id: "p1", price_table_id: "atacado", min_quantity: 10, price: 8 }], "p1", "atacado", 5)).toBe(10)
  })
})
