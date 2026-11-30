import { describe, expect, it } from "vitest"

import { creditProblem } from "./credit"

describe("creditProblem", () => {
  it("libera quando o limite cobre", () => {
    expect(creditProblem({ credit_limit: 500, open_amount: 200, overdue_amount: 0 }, 300)).toBeNull()
  })

  it("recusa sem limite, inadimplente ou acima do disponível", () => {
    expect(creditProblem({ credit_limit: 0, open_amount: 0, overdue_amount: 0 }, 10)).toMatch(/limite de crédito/)
    expect(creditProblem({ credit_limit: 500, open_amount: 50, overdue_amount: 50 }, 10)).toMatch(/inadimplente/)
    expect(creditProblem({ credit_limit: 500, open_amount: 450, overdue_amount: 0 }, 60)).toMatch(/Limite insuficiente/)
    expect(creditProblem(null, 10)).toMatch(/não encontrado/)
  })
})
