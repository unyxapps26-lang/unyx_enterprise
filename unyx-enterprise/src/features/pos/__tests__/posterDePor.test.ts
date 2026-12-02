import { describe, expect, it } from "vitest"

import { DEFAULT_DOCUMENT_SETTINGS, documentGeometry } from "@/features/pos/posterEditorCore"
import {
  DEFAULT_FIELDS,
  FIELD_KEYS,
  DEFAULT_STYLES,
  TEMPLATE_STYLE_PRESETS,
  cloneStyles,
  deriveFields,
  normalizeFields,
  normalizeStylesByTemplate,
  oldPriceDisplay,
} from "@/features/pos/posterModel"
import { postersFromRows } from "@/features/pos/posterSheet"
import { buildPosterSvg, strikeSegments } from "@/features/pos/posterSvg"

describe("preço DE / POR", () => {
  it("formata o preço antigo", () => {
    expect(oldPriceDisplay("12")).toBe("DE R$ 12,00")
    expect(oldPriceDisplay("12,9")).toBe("DE R$ 12,90")
    expect(oldPriceDisplay("12.50")).toBe("DE R$ 12,50")
    expect(oldPriceDisplay("R$ 12,00")).toBe("DE R$ 12,00")
    expect(oldPriceDisplay("de r$ 12,00")).toBe("DE R$ 12,00")
    expect(oldPriceDisplay("  ")).toBe("")
  })

  it("POR só aparece quando há preço DE", () => {
    expect(deriveFields({ ...DEFAULT_FIELDS }).preco_por).toBe("")
    const shown = deriveFields({ ...DEFAULT_FIELDS, preco_de: "12,00" })
    expect(shown.preco_de).toBe("DE R$ 12,00")
    expect(shown.preco_por).toBe("POR")
  })

  it("textos salvos antes do DE/POR ganham DE vazio e POR padrão", () => {
    const old: Partial<typeof DEFAULT_FIELDS> = { ...DEFAULT_FIELDS }
    delete old.preco_de
    delete old.preco_por
    const fields = normalizeFields(old)
    expect(fields.preco_de).toBe("")
    expect(fields.preco_por).toBe("POR")
  })

  it("DE e POR nascem acima dos algarismos do preço, na mesma linha, DE riscado", () => {
    for (const templateId of [undefined, ...Object.keys(TEMPLATE_STYLE_PRESETS)]) {
      const styles = cloneStyles(templateId)
      expect(styles.preco_de.y).toBe(styles.preco_por.y)
      expect(styles.preco_de.y).toBeLessThan(styles.preco_reais.y)
      expect(styles.preco_de.textAlign).toBe("end")
      expect(styles.preco_por.textAlign).toBe("start")
      expect(styles.preco_de.strike).toBe(true)
      expect(styles.preco_por.strike).toBe(false)
    }
  })

  it("layout salvo antes do DE/POR posiciona os novos campos pelo preço salvo", () => {
    const saved: Partial<ReturnType<typeof cloneStyles>> = cloneStyles("public:super-dia.png")
    delete saved.preco_de
    delete saved.preco_por
    const styles = normalizeStylesByTemplate({ t: saved as never }).t
    expect(styles.preco_de.y).toBeLessThan(saved.preco_reais!.y)
    expect(styles.produto.strike).toBe(false)
  })

  it("risca só o valor, não o DE", () => {
    const style = { ...DEFAULT_STYLES.preco_de, textAlign: "start" as const }
    const [whole] = strikeSegments("produto", ["DE R$ 12,00"], { ...style, strike: true }, 40, 100, 50, 44)
    const [value] = strikeSegments("preco_de", ["DE R$ 12,00"], style, 40, 100, 50, 44)
    expect(value.x1).toBeGreaterThan(whole.x1)
    expect(value.x2).toBe(whole.x2)
    expect(strikeSegments("preco_de", ["X"], { ...style, strike: false }, 40, 100, 50, 44)).toEqual([])
  })

  it("o SVG exportado leva o risco e o POR", () => {
    const styles = cloneStyles("public:aproveite-agora.png")
    const svg = buildPosterSvg(
      "data:image/png;base64,",
      deriveFields({ ...DEFAULT_FIELDS, preco_de: "29,99" }),
      styles,
      [],
      [...FIELD_KEYS],
      documentGeometry(DEFAULT_DOCUMENT_SETTINGS, 800),
      DEFAULT_DOCUMENT_SETTINGS
    )
    expect(svg).toContain("DE R$ 29,99")
    expect(svg).toContain(">POR<")
    expect(svg).toMatch(/<line [^>]*stroke-linecap="round"/)
  })

  it("planilha lê a coluna Preço De", () => {
    const { posters } = postersFromRows([
      { produto: "CAFE", preco_de: "19,9", preco: "15,99" } as never,
      { produto: "ARROZ", preco: "24,99" } as never,
    ])
    expect(posters[0].preco_de).toBe("19,90")
    expect(posters[0].preco_reais).toBe("15")
    expect(posters[1].preco_de).toBe("")
  })
})
