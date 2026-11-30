// Regras operacionais de Configurações > Operação, aplicadas ao liberar intervalo/café
// e nos avisos do Mapa de postos e do Caixa.

export interface PeakWindow {
  start: number // minutos desde 00:00
  end: number
  label: string
}

/** "11:30-14:00, 18:00-20:00" -> janelas. Devolve null se o texto for inválido. */
export function parsePeakWindows(text: string | null | undefined): PeakWindow[] | null {
  const raw = (text ?? "").trim()
  if (!raw) return []
  const windows: PeakWindow[] = []
  for (const part of raw.split(",")) {
    const m = part.trim().match(/^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/)
    if (!m) return null
    const [h1, m1, h2, m2] = m.slice(1).map(Number)
    if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null
    const start = h1 * 60 + m1
    const end = h2 * 60 + m2
    if (end === start) return null
    windows.push({ start, end, label: `${m[1]}:${m[2]}–${m[3]}:${m[4]}` })
  }
  return windows
}

/** Janela atual (aceita janela que passa da meia-noite, ex.: 22:00-02:00). */
export function currentPeak(windows: PeakWindow[], nowMinutes: number) {
  return (
    windows.find((w) =>
      w.start < w.end ? nowMinutes >= w.start && nowMinutes < w.end : nowMinutes >= w.start || nowMinutes < w.end
    ) ?? null
  )
}

export interface BreakRuleSettings {
  require_cashier_cash_count?: boolean | null
  require_coverage_before_break?: boolean | null
  block_break_on_peak_hours?: boolean | null
  peak_windows?: string | null
}

export interface BreakRuleCheck {
  kind: "peak" | "coverage" | "cash_count"
  message: string
}

/**
 * Verificações antes de liberar um intervalo agora. Cada item vira uma confirmação
 * ("liberar mesmo assim?"); a sangria, quando confirmada, é registrada.
 */
export function evaluateBreakRules(input: {
  settings: BreakRuleSettings | null | undefined
  nowMinutes: number
  postType: string | null | undefined
  postName: string | null | undefined
  freeToCover: number
}): BreakRuleCheck[] {
  const s = input.settings
  if (!s) return []
  const checks: BreakRuleCheck[] = []

  if (s.block_break_on_peak_hours) {
    const peak = currentPeak(parsePeakWindows(s.peak_windows) ?? [], input.nowMinutes)
    if (peak) {
      checks.push({ kind: "peak", message: `Horário de pico (${peak.label}): a regra protege a operação de intervalos agora.` })
    }
  }

  if (s.require_coverage_before_break && input.freeToCover <= 0) {
    checks.push({
      kind: "coverage",
      message: `Ninguém livre para cobrir ${input.postName ? `o posto ${input.postName}` : "o posto"} durante o intervalo.`,
    })
  }

  if (s.require_cashier_cash_count && input.postType === "cashier") {
    checks.push({
      kind: "cash_count",
      message: `A sangria do ${input.postName ?? "caixa"} precisa ser feita antes do intervalo.`,
    })
  }

  return checks
}

// Cargos que contam como responsável no turno (comparados sem acento, em minúsculas).
const RESPONSIBLE_KEYWORDS = ["gerente", "supervisor", "supervisora", "responsavel", "lider", "encarregado", "encarregada", "farmaceutico", "farmaceutica", "coordenador", "coordenadora"]

export function isResponsibleRole(role: string | null | undefined) {
  if (!role) return false
  const text = role.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  return RESPONSIBLE_KEYWORDS.some((k) => text.includes(k))
}

/** Valor em caixa que pede sangria (0 ou vazio desliga o aviso). */
export function needsCashCount(expectedAmount: number | null | undefined, alertAmount: number | null | undefined) {
  return Boolean(alertAmount && alertAmount > 0 && (expectedAmount ?? 0) >= alertAmount)
}
