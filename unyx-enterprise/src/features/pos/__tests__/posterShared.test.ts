import { describe, expect, it } from "vitest"

import {
  isSharedTemplateId,
  sharedTemplateId,
  sharedTemplatePermissions,
  sharedTemplatesBranchId,
} from "../posterShared"

describe("shared poster templates per branch", () => {
  it("lets admins manage any branch and managers only their own", () => {
    const admin = sharedTemplatePermissions({ role: "admin", branch_id: null })
    expect(admin.canManage("b1")).toBe(true)
    expect(admin.canManage(null)).toBe(false)

    const manager = sharedTemplatePermissions({ role: "branch_manager", branch_id: "b1" })
    expect(manager.canManage("b1")).toBe(true)
    expect(manager.canManage("b2")).toBe(false)

    const supervisor = sharedTemplatePermissions({ role: "supervisor", branch_id: "b1" })
    expect(supervisor.canManage("b1")).toBe(true)

    const operator = sharedTemplatePermissions({ role: "operator", branch_id: "b1" })
    expect(operator.canManage("b1")).toBe(false)
    expect(sharedTemplatePermissions(null).canManage("b1")).toBe(false)
  })

  it("shows one branch at a time: own branch for staff, chosen branch for admins", () => {
    const base = { ownBranchId: "own", selectedBranchId: "selected", pickedBranchId: "picked", firstBranchId: "first" }
    expect(sharedTemplatesBranchId({ ...base, isAdmin: false })).toBe("own")
    expect(sharedTemplatesBranchId({ ...base, isAdmin: true })).toBe("selected")
    expect(sharedTemplatesBranchId({ ...base, isAdmin: true, selectedBranchId: null })).toBe("picked")
    expect(
      sharedTemplatesBranchId({ ...base, isAdmin: true, selectedBranchId: null, pickedBranchId: null })
    ).toBe("first")
    expect(sharedTemplatesBranchId({ ...base, isAdmin: false, ownBranchId: null })).toBeNull()
  })

  it("marks template ids that come from the branch", () => {
    expect(sharedTemplateId("abc")).toBe("shared:abc")
    expect(isSharedTemplateId("shared:abc")).toBe(true)
    expect(isSharedTemplateId("upload:x.png")).toBe(false)
    expect(isSharedTemplateId(null)).toBe(false)
  })
})
