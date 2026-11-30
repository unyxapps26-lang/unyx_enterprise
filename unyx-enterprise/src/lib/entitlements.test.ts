import { describe, expect, it } from "vitest"

import { cheapestPlanWithModule, isPathLocked, moduleForPath } from "./entitlements"

describe("moduleForPath", () => {
  it("mapeia telas e subtelas", () => {
    expect(moduleForPath("/app/dashboard")).toBe("unyx_ops")
    expect(moduleForPath("/app/pos/sell")).toBe("unyx_pos")
    expect(moduleForPath("/app/finance")).toBe("unyx_finance")
  })

  it("não bloqueia Início, cobrança nem admin", () => {
    expect(moduleForPath("/app")).toBeNull()
    expect(moduleForPath("/app/billing")).toBeNull()
    expect(moduleForPath("/app/platform")).toBeNull()
  })

  it("não confunde prefixos parecidos", () => {
    expect(moduleForPath("/app/posters-extra")).toBeNull()
  })
})

describe("isPathLocked", () => {
  const ent = {
    enforced: true,
    modules: [
      { key: "unyx_ops", enabled: true },
      { key: "unyx_finance", enabled: false },
    ],
  }

  it("bloqueia módulo desligado só com a cobrança ligada", () => {
    expect(isPathLocked(ent, "/app/finance")).toBe(true)
    expect(isPathLocked({ ...ent, enforced: false }, "/app/finance")).toBe(false)
    expect(isPathLocked({ ...ent, legacy: true }, "/app/finance")).toBe(false)
  })

  it("libera módulo ligado, desconhecido ou sem dados", () => {
    expect(isPathLocked(ent, "/app/dashboard")).toBe(false)
    expect(isPathLocked(ent, "/app/ai")).toBe(false)
    expect(isPathLocked(null, "/app/finance")).toBe(false)
  })
})

describe("cheapestPlanWithModule", () => {
  const plans = [
    { plan: "enterprise", price_cents: 14999 },
    { plan: "starter", price_cents: 5999 },
    { plan: "growth", price_cents: 9999 },
  ]
  const planModules = [
    { plan: "starter", module_key: "unyx_finance", level: "none" },
    { plan: "growth", module_key: "unyx_finance", level: "full" },
    { plan: "enterprise", module_key: "unyx_finance", level: "full" },
    { plan: "growth", module_key: "unyx_ai", level: "optional" },
    { plan: "enterprise", module_key: "unyx_ai", level: "full" },
  ]

  it("escolhe o plano mais barato que inclui o módulo", () => {
    expect(cheapestPlanWithModule("unyx_finance", planModules, plans)).toBe("growth")
    expect(cheapestPlanWithModule("unyx_ai", planModules, plans)).toBe("enterprise")
    expect(cheapestPlanWithModule("unyx_x", planModules, plans)).toBeNull()
  })
})
