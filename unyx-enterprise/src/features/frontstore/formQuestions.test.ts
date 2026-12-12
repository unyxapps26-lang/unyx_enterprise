import { describe, expect, it } from "vitest"

import {
  parseQuestion,
  serializeQuestion,
} from "./formQuestions"
import { formTemplates } from "./formTemplates"
import { fitsSegment } from "@/lib/segmentFeatures"

describe("formQuestions", () => {
  it("keeps legacy questions untouched", () => {
    expect(parseQuestion("Nome completo")).toEqual({
      raw: "Nome completo",
      label: "Nome completo",
      kind: "auto",
      options: [],
      required: true,
    })
  })

  it("parses choice options and optional flag", () => {
    const parsed = parseQuestion("Pontualidade ::choice=No horario|Atraso|Falta")
    expect(parsed).toMatchObject({
      label: "Pontualidade",
      kind: "choice",
      options: ["No horario", "Atraso", "Falta"],
      required: true,
    })
    expect(parseQuestion("Obs ::long_text?")).toMatchObject({
      kind: "long_text",
      required: false,
    })
  })

  it("ignores unknown kinds", () => {
    expect(parseQuestion("Algo ::inexistente").kind).toBe("auto")
  })

  it("round-trips every template question", () => {
    for (const template of formTemplates) {
      for (const raw of template.questions) {
        expect(serializeQuestion(parseQuestion(raw))).toBe(raw)
      }
      const labels = template.questions.map((raw) => parseQuestion(raw).label)
      expect(new Set(labels).size).toBe(labels.length)
    }
  })
})

describe("form templates by segment", () => {
  it("gives restaurants their own food-safety templates and hides store-only ones", () => {
    const forRestaurant = formTemplates.filter((t) => fitsSegment("restaurant", t.segments))
    const forSupermarket = formTemplates.filter((t) => fitsSegment("supermarket", t.segments))
    const keys = (list: typeof formTemplates) => list.map((t) => t.key)
    expect(keys(forRestaurant)).toEqual(expect.arrayContaining(["rest-kitchen-opening", "rest-temperature-log", "rest-receiving"]))
    expect(keys(forRestaurant)).not.toContain("front-opening")
    expect(keys(forRestaurant)).not.toContain("front-store-control")
    expect(keys(forSupermarket)).toContain("front-opening")
    expect(keys(forSupermarket)).not.toContain("rest-temperature-log")
    expect(new Set(formTemplates.map((t) => t.key)).size).toBe(formTemplates.length)
  })
})
