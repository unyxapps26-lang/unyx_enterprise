import { describe, expect, it } from "vitest"

import { normalizeColumn } from "@/lib/spreadsheet"
import type { SpreadsheetRow } from "@/lib/spreadsheet"

import {
  matchesProductSearch,
  posterFromProduct,
  postersFromRows,
  posterUnit,
  sheetTemplateCsv,
} from "../posterSheet"

// Monta uma linha como o leitor de planilhas faz: chaves já normalizadas.
function row(values: Record<string, unknown>): SpreadsheetRow {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [normalizeColumn(key), value]))
}

describe("posterSheet", () => {
  it("creates one poster per row with price split into reais and centavos", () => {
    const { posters, skipped } = postersFromRows([
      row({ Produto: "ARROZ", Descrição: "PACOTE 5KG", Preço: "24,99", Unidade: "UNID", Validade: "ATÉ 25/05", Observação: "x" }),
      row({ Produto: "FEIJÃO", Preço: 7.9 }),
      row({ Produto: "CAFÉ", Preço: "R$ 12" }),
      row({ Preço: "5,00" }),
    ])

    expect(posters).toHaveLength(3)
    expect(skipped).toBe(1)
    expect(posters[0]).toMatchObject({
      produto: "ARROZ",
      descricao: "PACOTE 5KG",
      preco_reais: "24",
      preco_centavos: "99",
      unidade: "UNID",
      validade: "ATÉ 25/05",
      observacao: "x",
    })
    expect(posters[1]).toMatchObject({ preco_reais: "7", preco_centavos: "90" })
    expect(posters[2]).toMatchObject({ preco_reais: "12", preco_centavos: "" })
  })

  it("accepts separate reais/centavos columns and dates as validity", () => {
    const { posters } = postersFromRows([
      row({ Nome: "LEITE", Reais: "5", Centavos: "49", Validade: new Date(Date.UTC(2026, 4, 25)) }),
    ])

    expect(posters[0]).toMatchObject({
      produto: "LEITE",
      preco_reais: "5",
      preco_centavos: "49",
      validade: "OFERTA VÁLIDA ATÉ 25/05",
    })
  })

  it("provides a CSV template with the expected headers", () => {
    expect(sheetTemplateCsv()).toContain("Produto;Descrição;Complemento;Preço De;Preço;Unidade;Validade;Observação")
  })
})

describe("poster from product catalog", () => {
  const keep = { complemento: "LEVE 3 PAGUE 2", validade: "OFERTA VÁLIDA ATÉ 10/12", observacao: "ENQUANTO DURAREM OS ESTOQUES" }

  it("fills name, brand and size, split price and unit, keeping campaign texts", () => {
    expect(
      posterFromProduct(
        { name: "Arroz tipo 1", brand: "Camil", size_label: "5kg", description: null, price: 24.9, unit: "un" },
        keep
      )
    ).toEqual({
      produto: "ARROZ TIPO 1",
      descricao: "CAMIL 5KG",
      preco_de: "",
      preco_reais: "24",
      preco_centavos: "90",
      unidade: "UNID",
      ...keep,
    })
  })

  it("falls back to the description and leaves the price empty when it is zero", () => {
    const poster = posterFromProduct(
      { name: "Pão francês", brand: null, size_label: null, description: "Assado na hora", price: 0, unit: "kg" },
      keep
    )
    expect(poster.descricao).toBe("ASSADO NA HORA")
    expect(poster.preco_reais).toBe("")
    expect(poster.unidade).toBe("KG")
  })

  it("maps common units and keeps unknown ones in upper case", () => {
    expect(posterUnit("UND")).toBe("UNID")
    expect(posterUnit("bandeja")).toBe("BANDEJA")
  })

  it("searches by name without accents, barcode and sku", () => {
    const product = { name: "Feijão Carioca", barcode: "7891234567890", sku: "FJ-01", brand: "Kicaldo" }
    expect(matchesProductSearch(product, "feijao kica")).toBe(true)
    expect(matchesProductSearch(product, "78912345")).toBe(true)
    expect(matchesProductSearch(product, "fj-01")).toBe(true)
    expect(matchesProductSearch(product, "arroz")).toBe(false)
  })
})

describe("complemento column", () => {
  it("reads Complemento into its own field, not into Descrição", () => {
    const { posters } = postersFromRows([
      row({ Produto: "CERVEJA", Descrição: "LATA 350ML", Complemento: "LEVE 12 PAGUE 10", Preço: "3,49" }),
      row({ Produto: "ARROZ", Preço: "24,99" }),
    ])
    expect(posters[0]).toMatchObject({ descricao: "LATA 350ML", complemento: "LEVE 12 PAGUE 10" })
    expect(posters[1].complemento).toBe("")
  })

  it("lists Complemento in the template spreadsheet", () => {
    expect(sheetTemplateCsv()).toContain("Descrição;Complemento;Preço")
  })
})
