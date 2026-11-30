// CPF e CNPJ: validação pelo dígito verificador e máscara de exibição.

export function onlyDigits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "")
}

function allSame(digits: string) {
  return /^(\d)\1+$/.test(digits)
}

export function isValidCpf(value: string) {
  const d = onlyDigits(value)
  if (d.length !== 11 || allSame(d)) return false
  for (const size of [9, 10]) {
    let sum = 0
    for (let i = 0; i < size; i += 1) sum += Number(d[i]) * (size + 1 - i)
    const check = ((sum * 10) % 11) % 10
    if (check !== Number(d[size])) return false
  }
  return true
}

export function isValidCnpj(value: string) {
  const d = onlyDigits(value)
  if (d.length !== 14 || allSame(d)) return false
  const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  for (const size of [12, 13]) {
    const w = weights.slice(weights.length - size)
    const sum = w.reduce((acc, weight, i) => acc + Number(d[i]) * weight, 0)
    const rest = sum % 11
    const check = rest < 2 ? 0 : 11 - rest
    if (check !== Number(d[size])) return false
  }
  return true
}

/** "" é aceito (documento opcional); senão precisa ser CPF ou CNPJ válido. */
export function documentError(value: string | null | undefined) {
  const d = onlyDigits(value)
  if (!d) return null
  if (d.length === 11) return isValidCpf(d) ? null : "CPF inválido. Confira os números."
  if (d.length === 14) return isValidCnpj(d) ? null : "CNPJ inválido. Confira os números."
  return "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos)."
}

export function formatDocument(value: string | null | undefined) {
  const d = onlyDigits(value)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
  return value ?? ""
}
