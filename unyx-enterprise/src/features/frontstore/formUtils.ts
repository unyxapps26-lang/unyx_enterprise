import { Boxes, FileText, ShieldCheck, UserRound, Users, type LucideIcon } from "lucide-react"

import type { OperationalForm, UserRole } from "@/types/domain"
import { RATING_VALUES, type ParsedQuestion } from "./formQuestions"

export function normalizeText(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("pt-BR")
}

/** Palavras do texto (sem acento). "e-mail" vira "email" para casar como uma palavra só. */
function words(value: string) {
  return normalizeText(value)
    .replace(/\be-mail/g, "email")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Alguma palavra do texto começa por um dos termos ("hora" casa "horário", não "melhorar"). */
export function hasWordStarting(value: string, terms: string[]) {
  const list = words(value)
  return terms.some((term) => list.some((word) => word.startsWith(term)))
}

export function scopeLabel(form: Pick<OperationalForm, "branches" | "sectors">) {
  const branch = form.branches?.name ?? "Toda empresa"
  return form.sectors?.name ? `${branch} - ${form.sectors.name}` : branch
}

export function printableForm(item: OperationalForm) {
  return {
    title: item.title,
    description: item.description,
    category: item.category,
    scope: scopeLabel(item),
    questions: item.questions,
  }
}

// ------------------------------------------------------------------ categorias

export type CategoryKey = "atendimento" | "fiscal" | "operacional" | "rh" | "outros"

const categoryStyles: Record<
  CategoryKey,
  { label: string; icon: LucideIcon; iconTone: string; badgeClass: string }
> = {
  atendimento: {
    label: "Atendimento",
    icon: UserRound,
    iconTone: "bg-sky-600",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-sky-300",
  },
  fiscal: {
    label: "Fiscal",
    icon: ShieldCheck,
    iconTone: "bg-amber-600",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300",
  },
  operacional: {
    label: "Operacional",
    icon: Boxes,
    iconTone: "bg-emerald-600",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300",
  },
  rh: {
    label: "RH",
    icon: Users,
    iconTone: "bg-rose-600",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-300",
  },
  outros: {
    label: "Outros",
    icon: FileText,
    iconTone: "bg-violet-600",
    badgeClass: "border-[color:var(--border-soft)] bg-[color:var(--bg-surface-soft)] text-[color:var(--text-muted)]",
  },
}

export const categoryFilters: Array<[CategoryKey | "all", string]> = [
  ["all", "Todos"],
  ["atendimento", "Atendimento"],
  ["fiscal", "Fiscal"],
  ["operacional", "Operacional"],
  ["rh", "RH"],
  ["outros", "Outros"],
]

// Palavras-chave comparadas com texto sem acento: não acentuar.
const categoryTerms: Array<[CategoryKey, string[]]> = [
  ["atendimento", ["cliente", "satisfacao", "reclam", "atendimento"]],
  ["fiscal", ["fiscal", "auditoria", "ronda", "conferencia"]],
  ["rh", ["rh", "avaliacao", "advertencia", "feedback", "colaborador"]],
  ["operacional", ["operacional", "controle", "inventario", "checklist", "setor"]],
]

export function categoryGroup(form: Pick<OperationalForm, "category" | "title">) {
  const explicit = normalizeText(form.category).trim()
  const key =
    (categoryTerms.find(([category]) => category === explicit)?.[0]) ??
    categoryTerms.find(([, terms]) => hasWordStarting(`${form.category ?? ""} ${form.title}`, terms))?.[0] ??
    "outros"
  const style = categoryStyles[key]
  return {
    key,
    ...style,
    label: key === "outros" ? form.category?.trim() || style.label : style.label,
  }
}

// ------------------------------------------------------------------ campos de resposta

export type FieldKind =
  | "text"
  | "long_text"
  | "cpf"
  | "phone"
  | "email"
  | "date"
  | "time"
  | "choice"
  | "rating"
  | "employee"

/** Detecção legada (tipo "Automático"): pelo começo das palavras do rótulo. */
export function detectFieldKind(label: string): FieldKind {
  if (hasWordStarting(label, ["cpf"])) return "cpf"
  if (hasWordStarting(label, ["telefone", "celular", "whatsapp"])) return "phone"
  if (hasWordStarting(label, ["email"])) return "email"
  if (hasWordStarting(label, ["data", "nascimento"])) return "date"
  if (hasWordStarting(label, ["hora", "horario"])) return "time"
  if (hasWordStarting(label, ["descreva", "descricao", "detalhe", "motivo", "observacao", "ocorrencia"])) {
    return "long_text"
  }
  return "text"
}

/** O campo que a tela mostra. Validação e máscara usam sempre este mesmo valor. */
export function fieldKind(question: ParsedQuestion): FieldKind {
  return question.kind === "auto" ? detectFieldKind(question.label) : question.kind
}

export function maskCpf(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
}

export function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11)
  if (digits.length <= 2) return digits ? `(${digits}` : ""
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

export function normalizeAnswer(kind: FieldKind, value: string) {
  if (kind === "cpf") return maskCpf(value)
  if (kind === "phone") return maskPhone(value)
  return value
}

export function isValidAnswer(question: ParsedQuestion, value: string | undefined) {
  const answer = value?.trim() ?? ""
  if (!answer) return !question.required
  const kind = fieldKind(question)
  if (kind === "choice") return question.options.includes(answer)
  if (kind === "rating") return RATING_VALUES.includes(answer)
  if (kind === "cpf") return /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(answer)
  if (kind === "phone") return /^\(\d{2}\) \d{4,5}-\d{4}$/.test(answer)
  if (kind === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)
  return true
}

// ------------------------------------------------------------------ permissões

/**
 * Espelha a policy "Users can manage operational forms": owner/admin gravam em qualquer
 * escopo; gerente e supervisor só na própria filial. Os demais apenas respondem.
 */
export function formPermissions(profile: { role: UserRole; branch_id: string | null } | null) {
  const isAdmin = profile?.role === "owner" || profile?.role === "admin"
  const ownBranchId =
    profile && (profile.role === "branch_manager" || profile.role === "supervisor")
      ? profile.branch_id
      : null
  return {
    isAdmin,
    ownBranchId,
    canCreate: isAdmin || Boolean(ownBranchId),
    canManage: (form: Pick<OperationalForm, "branch_id">) =>
      isAdmin || (Boolean(ownBranchId) && form.branch_id === ownBranchId),
  }
}
