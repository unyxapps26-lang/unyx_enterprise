import { describe, expect, it } from "vitest"

import {
  cloneStyles,
  DEFAULT_STYLES,
  FIELD_KEYS,
  FIELD_META,
  normalizeFields,
  normalizeQueueItem,
  normalizeStylesByTemplate,
  type PosterQueueItem,
  type PosterStyles,
} from "../posterModel"

describe("Complemento field", () => {
  it("shows right after Descrição in the Texto tab", () => {
    expect(FIELD_KEYS.indexOf("complemento")).toBe(FIELD_KEYS.indexOf("descricao") + 1)
    expect(FIELD_META.complemento.label).toBe("Complemento")
  })

  it("fills missing texts from older drafts with empty strings", () => {
    const fields = normalizeFields({ produto: "ARROZ", descricao: "5KG" } as never)
    expect(fields.complemento).toBe("")
    expect(fields.produto).toBe("ARROZ")
  })

  it("completes queue items saved before the field existed", () => {
    const { complemento: _omit, ...oldStyles } = DEFAULT_STYLES
    void _omit
    const oldItem = {
      id: "q1",
      templateId: "public:aproveite-agora.png",
      fields: { produto: "ARROZ", descricao: "", preco_reais: "9", preco_centavos: "99", unidade: "", validade: "", observacao: "" },
      styles: oldStyles as unknown as PosterStyles,
      customElements: [],
      layerOrder: ["produto", "descricao", "preco_reais", "preco_centavos", "unidade", "validade", "observacao"],
      priceCentsReduced: true,
      createdAt: "2026-11-30T00:00:00Z",
    } as unknown as PosterQueueItem
    const item = normalizeQueueItem(oldItem)
    expect(item.fields.complemento).toBe("")
    // Nasce logo abaixo da descrição salva, no mesmo estilo e menor.
    expect(item.styles.complemento.y).toBeGreaterThan(oldStyles.descricao.y)
    expect(item.styles.complemento.y).toBeLessThan(oldStyles.descricao.y + 6)
    expect(item.styles.complemento.color).toBe(oldStyles.descricao.color)
    expect(item.styles.complemento.fontSize).toBe(Math.round(oldStyles.descricao.fontSize * 0.8))
    expect(item.layerOrder).toContain("complemento")
  })

  it("puts Complemento under Descrição in layouts saved before it existed", () => {
    const saved = cloneStyles("public:aproveite-agora.png")
    const { complemento: _drop, ...old } = saved
    void _drop
    const normalized = normalizeStylesByTemplate({ t: old as unknown as PosterStyles }).t
    expect(normalized.complemento.y).toBeGreaterThan(saved.descricao.y)
    expect(normalized.complemento.y).toBeLessThan(saved.validade.y - 2)
  })

  it("places Complemento between Descrição and Validade on library templates", () => {
    const styles = cloneStyles("public:aproveite-agora.png")
    expect(styles.complemento.y).toBeGreaterThan(styles.descricao.y)
    expect(styles.complemento.y).toBeLessThan(styles.validade.y)
  })
})
