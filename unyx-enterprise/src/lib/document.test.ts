import { describe, expect, it } from "vitest"

import { documentError, formatDocument, isValidCnpj, isValidCpf } from "./document"

describe("CPF e CNPJ", () => {
  it("valida pelo dígito verificador", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true)
    expect(isValidCpf("529.982.247-24")).toBe(false)
    expect(isValidCpf("111.111.111-11")).toBe(false)
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true)
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false)
    expect(isValidCnpj("00000000000000")).toBe(false)
  })

  it("mensagem de erro clara e documento opcional", () => {
    expect(documentError("")).toBeNull()
    expect(documentError("11222333000181")).toBeNull()
    expect(documentError("11222333000180")).toMatch(/CNPJ inválido/)
    expect(documentError("123")).toMatch(/11 dígitos/)
  })

  it("formata com máscara", () => {
    expect(formatDocument("52998224725")).toBe("529.982.247-25")
    expect(formatDocument("11222333000181")).toBe("11.222.333/0001-81")
    expect(formatDocument("123")).toBe("123")
  })
})
