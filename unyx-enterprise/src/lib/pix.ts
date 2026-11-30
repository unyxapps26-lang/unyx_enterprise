// PIX "copia e cola" (BR Code estático, padrão EMV do Banco Central), sem dependências.

function field(id: string, value: string) {
  return `${id}${value.length.toString().padStart(2, "0")}${value}`
}

// Nome e cidade: sem acento, maiúsculas e só caracteres aceitos pelos bancos.
function sanitize(value: string, max: number) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, max)
}

export function crc16(payload: string) {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

export function buildPixPayload(input: {
  key: string
  name: string
  city: string
  amountCents?: number | null
  txid?: string | null
}) {
  const txid = (input.txid ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***"
  const parts = [
    field("00", "01"),
    field("26", field("00", "br.gov.bcb.pix") + field("01", input.key.trim())),
    field("52", "0000"),
    field("53", "986"),
  ]
  if (input.amountCents && input.amountCents > 0) {
    parts.push(field("54", (input.amountCents / 100).toFixed(2)))
  }
  parts.push(
    field("58", "BR"),
    field("59", sanitize(input.name, 25) || "RECEBEDOR"),
    field("60", sanitize(input.city, 15) || "BRASIL"),
    field("62", field("05", txid))
  )
  const withoutCrc = parts.join("") + "6304"
  return withoutCrc + crc16(withoutCrc)
}
