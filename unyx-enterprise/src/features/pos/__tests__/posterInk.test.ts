import { describe, expect, it } from "vitest"

import { createCustomElement } from "@/features/pos/posterEditorElements"
import { FIELD_KEYS, POSTER_INK, TEMPLATE_STYLE_PRESETS, cloneStyles } from "@/features/pos/posterModel"

describe("cor padrão preta", () => {
  it("todo campo nasce preto e sem contorno, em qualquer template", () => {
    for (const templateId of [undefined, ...Object.keys(TEMPLATE_STYLE_PRESETS)]) {
      const styles = cloneStyles(templateId)
      for (const key of FIELD_KEYS) {
        expect(styles[key].color, `${templateId}:${key}`).toBe(POSTER_INK)
        expect(styles[key].stroke, `${templateId}:${key}`).toBe("none")
      }
    }
  })

  it("elementos novos usam preto", () => {
    expect(createCustomElement("text").color).toBe(POSTER_INK)
    expect(createCustomElement("shape").fill).toBe(POSTER_INK)
    const badge = createCustomElement("badge")
    expect([badge.color, badge.stroke]).toEqual([POSTER_INK, POSTER_INK])
    expect(createCustomElement("barcode").color).toBe(POSTER_INK)
  })
})
