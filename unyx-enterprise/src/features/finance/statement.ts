import { parseDecimal } from "../erp/helpers"

export interface StatementRow {
  line_date: string
  description: string | null
  amount: number
}

/**
 * Lê linhas coladas do extrato no formato "data;descrição;valor" (ou separadas por TAB,
 * como vêm de uma planilha). Data em dd/mm/aaaa ou aaaa-mm-dd; saídas com valor negativo.
 * Devolve as linhas válidas e o número (1, 2...) das inválidas.
 */
export function parseStatementText(text: string) {
  const rows: StatementRow[] = []
  const errors: number[] = []
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line, index) => {
      const parts = line.split(/[;\t]/).map((part) => part.trim())
      if (parts.length < 2) {
        errors.push(index + 1)
        return
      }
      const rawDate = parts[0]
      const amount = parseDecimal(parts[parts.length - 1].replace(/^R\$\s*/i, ""))
      const description = parts.length > 2 ? parts.slice(1, -1).join(" ").trim() : ""
      const br = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
      const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null
      if (!iso || Number.isNaN(amount) || amount === 0) {
        errors.push(index + 1)
        return
      }
      rows.push({ line_date: iso, description: description || null, amount })
    })
  return { rows, errors }
}
