import { useQueryClient } from "@tanstack/react-query"

// ---------------------------------------------------------------- números

/** Aceita "1.234,56", "1234,56" ou "1234.56". */
export function parseDecimal(value: string): number {
  const text = value.trim()
  if (!text) return Number.NaN
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text
  return Number(normalized)
}

export function formatBRL(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return "-"
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
}

export function formatQty(value: number | null | undefined, unit?: string | null) {
  if (value == null) return "-"
  const text = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value)
  return unit ? `${text} ${unit}` : text
}

export function todayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function addDaysKey(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function daysUntil(dateKey: string | null | undefined) {
  if (!dateKey) return null
  const target = new Date(`${dateKey.slice(0, 10)}T12:00:00`)
  const today = new Date(`${todayKey()}T12:00:00`)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

/** Botão "Atualizar" das telas: recarrega as listas das chaves informadas. */
export function useRefresh(keys: string[]) {
  const queryClient = useQueryClient()
  return () => {
    for (const key of keys) void queryClient.invalidateQueries({ queryKey: [key] })
  }
}
