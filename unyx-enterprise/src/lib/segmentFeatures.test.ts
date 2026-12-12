import { describe, expect, it } from "vitest"

import { ALL_SEGMENTS, isPathInSegment } from "./segmentFeatures"

describe("segmentFeatures", () => {
  it("gives the supermarket every existing screen", () => {
    for (const path of ["/app", "/app/pos/sell", "/app/pos/coins", "/app/allocation", "/app/stock", "/app/settings"]) {
      expect(isPathInSegment("supermarket", path)).toBe(true)
    }
  })

  it("keeps the shared base for every segment", () => {
    for (const segment of ALL_SEGMENTS) {
      for (const path of ["/app", "/app/profile", "/app/billing", "/app/settings", "/app/branches", "/app/employees", "/app/users"]) {
        expect(isPathInSegment(segment, path)).toBe(true)
      }
    }
  })

  it("keeps supermarket screens away from the other segments until they are adapted", () => {
    expect(isPathInSegment("restaurant", "/app/pos/coins")).toBe(false)
    expect(isPathInSegment("pharmacy", "/app/allocation")).toBe(false)
    expect(isPathInSegment("other", "/app/pos/sell")).toBe(false)
    expect(isPathInSegment("retail_store", "/app/appx")).toBe(false)
  })

  it("does not block while the segment is unknown", () => {
    expect(isPathInSegment(null, "/app/pos/coins")).toBe(true)
  })
})
