import { describe, expect, it } from "vitest"

import { buildPixPayload, crc16 } from "./pix"

describe("crc16", () => {
  it("usa CRC16-CCITT (0x1021, inicial 0xFFFF)", () => {
    expect(crc16("123456789")).toBe("29B1")
  })
})

describe("buildPixPayload", () => {
  const payload = buildPixPayload({
    key: "contato@exemplo.com",
    name: "José da Silva Ltda.",
    city: "São Paulo",
    amountCents: 5999,
    txid: "UNYX1234abcd",
  })

  it("começa com o formato e a chave PIX", () => {
    expect(payload.startsWith("000201")).toBe(true)
    expect(payload).toContain("0014br.gov.bcb.pix0119contato@exemplo.com")
  })

  it("inclui valor, nome e cidade sem acento e o txid", () => {
    expect(payload).toContain("540559.99")
    expect(payload).toContain("5918JOSE DA SILVA LTDA")
    expect(payload).toContain("6009SAO PAULO")
    expect(payload).toContain("62160512UNYX1234abcd")
  })

  it("termina com CRC válido", () => {
    const body = payload.slice(0, -4)
    expect(body.endsWith("6304")).toBe(true)
    expect(payload.slice(-4)).toBe(crc16(body))
  })

  it("omite o valor quando não informado", () => {
    expect(buildPixPayload({ key: "k", name: "n", city: "c" })).not.toContain("5405")
  })
})
