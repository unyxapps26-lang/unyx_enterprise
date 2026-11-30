import { describe, expect, it } from "vitest"

import { MAX_FAVORITES, matchesQuery, toggleFavorite } from "./navFavorites"

describe("toggleFavorite", () => {
  it("adiciona e remove", () => {
    expect(toggleFavorite([], "/app/pos/sell")).toEqual(["/app/pos/sell"])
    expect(toggleFavorite(["/app/pos/sell"], "/app/pos/sell")).toEqual([])
  })

  it("mantém no máximo 5, saindo o mais antigo", () => {
    const full = ["/a", "/b", "/c", "/d", "/e"]
    const next = toggleFavorite(full, "/f")
    expect(next).toHaveLength(MAX_FAVORITES)
    expect(next[0]).toBe("/b")
    expect(next.at(-1)).toBe("/f")
  })
})

describe("matchesQuery", () => {
  it("ignora acento e maiúsculas", () => {
    expect(matchesQuery("Configurações Regras da empresa", "configuracoes")).toBe(true)
    expect(matchesQuery("Estoque Saldos por depósito", "ESTOQ")).toBe(true)
  })

  it("exige todas as palavras, em qualquer ordem", () => {
    expect(matchesQuery("Contas a receber Financeiro", "receber fin")).toBe(true)
    expect(matchesQuery("Contas a receber Financeiro", "receber caixa")).toBe(false)
  })
})
