import { Archive, CheckCircle2, CircleDot, Clock3, type LucideIcon } from "lucide-react"

import type {
  OperationalNote,
  OperationalNoteStatus,
  OperationalSupportPriority,
  UserRole,
} from "@/types/domain"
import { printHtml } from "./formPrint"
import { normalizeText } from "./formUtils"
import { buildNoteHtml } from "./operationalNotePrint"

export const priorityLabel: Record<OperationalSupportPriority, string> = {
  low: "Baixa",
  normal: "Normal",
  high: "Alta",
  urgent: "Urgente",
}

const priorityWeight: Record<OperationalSupportPriority, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
}

export const statusLabel: Record<OperationalNoteStatus, string> = {
  open: "Aberta",
  in_review: "Em análise",
  resolved: "Resolvida",
  archived: "Arquivada",
}

export const noteColumns: Array<{
  status: OperationalNoteStatus
  title: string
  empty: string
  icon: LucideIcon
  tone: string
}> = [
  {
    status: "open",
    title: "Em aberto",
    empty: "Nenhuma pendência aberta.",
    icon: CircleDot,
    tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200",
  },
  {
    status: "in_review",
    title: "Em análise",
    empty: "Nada em análise.",
    icon: Clock3,
    tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200",
  },
  {
    status: "resolved",
    title: "Resolvidas",
    empty: "Nenhuma resolvida ainda.",
    icon: CheckCircle2,
    tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200",
  },
  {
    status: "archived",
    title: "Arquivadas",
    empty: "Sem anotações arquivadas.",
    icon: Archive,
    tone: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200",
  },
]

export function isOverdue(note: OperationalNote, now: number) {
  return Boolean(
    note.due_at &&
      note.status !== "resolved" &&
      note.status !== "archived" &&
      new Date(note.due_at).getTime() < now
  )
}

/**
 * Pendências: atrasadas primeiro, depois urgência, depois o prazo mais próximo.
 * Resolvidas e arquivadas: as mais recentes primeiro.
 */
export function sortNotes(notes: OperationalNote[], now: number) {
  return notes.slice().sort((left, right) => {
    const done = left.status === "resolved" || left.status === "archived"
    if (done) {
      const leftTime = new Date(left.resolved_at ?? left.updated_at).getTime()
      const rightTime = new Date(right.resolved_at ?? right.updated_at).getTime()
      return rightTime - leftTime
    }
    const overdue = Number(isOverdue(right, now)) - Number(isOverdue(left, now))
    if (overdue !== 0) return overdue
    const priority = priorityWeight[left.priority] - priorityWeight[right.priority]
    if (priority !== 0) return priority
    const leftDue = left.due_at ? new Date(left.due_at).getTime() : Infinity
    const rightDue = right.due_at ? new Date(right.due_at).getTime() : Infinity
    if (leftDue !== rightDue) return leftDue - rightDue
    return new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
  })
}

export function matchesSearch(note: OperationalNote, query: string) {
  if (!query) return true
  return normalizeText(
    [note.title, note.content, note.category, note.resolution_note, note.user_profiles?.name]
      .filter(Boolean)
      .join(" ")
  ).includes(normalizeText(query))
}

/** Categorias já usadas, sem repetir variações de maiúscula, acento ou espaço. */
export function knownCategories(notes: OperationalNote[]) {
  const byKey = new Map<string, string>()
  for (const note of notes) {
    const value = note.category?.trim()
    if (!value) continue
    const key = normalizeText(value)
    if (!byKey.has(key)) byKey.set(key, value)
  }
  return [...byKey.values()].sort((left, right) => left.localeCompare(right, "pt-BR"))
}

export function scopeLabel(note: Pick<OperationalNote, "branches" | "sectors" | "branch_id">) {
  if (!note.branch_id) return "Toda empresa"
  const branch = note.branches?.name ?? "Filial"
  return note.sectors?.name ? `${branch} - ${note.sectors.name}` : branch
}

// ------------------------------------------------------------------ permissões

const BRANCH_WRITERS: UserRole[] = ["branch_manager", "supervisor", "operator"]

/**
 * Espelha supabase/operational_notes_branch_scope.sql: admin mexe em tudo; gerente,
 * supervisor e operador (fiscal) só na própria filial; excluir só admin, gerente e supervisor.
 */
export function notePermissions(profile: { role: UserRole; branch_id: string | null } | null) {
  const isAdmin = profile?.role === "owner" || profile?.role === "admin"
  const ownBranchId = profile && BRANCH_WRITERS.includes(profile.role) ? profile.branch_id : null
  const isManager = profile?.role === "branch_manager" || profile?.role === "supervisor"
  return {
    isAdmin,
    ownBranchId,
    canCreate: isAdmin || Boolean(ownBranchId),
    canWrite: (note: Pick<OperationalNote, "branch_id">) =>
      isAdmin || (Boolean(ownBranchId) && note.branch_id === ownBranchId),
    canDelete: (note: Pick<OperationalNote, "branch_id">) =>
      isAdmin || (isManager && Boolean(ownBranchId) && note.branch_id === ownBranchId),
  }
}

// ------------------------------------------------------------------ datas

/** ISO do banco (UTC) -> valor do campo de data/hora no fuso do navegador. */
export function toDatetimeLocal(value: string | null) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

/** Valor do campo (horário local, sem fuso) -> ISO com fuso, para o banco não tratar como UTC. */
export function fromDatetimeLocal(value: string) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function fullDateTime(value: string | null | undefined) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(",", "")
}

export function printNote(note: OperationalNote) {
  const resolution = note.resolution_note
    ? `\n\nSolução${note.resolver?.name ? ` (${note.resolver.name})` : ""}: ${note.resolution_note}`
    : ""
  printHtml(
    buildNoteHtml({
      title: note.title,
      content: `${note.content}${resolution}`,
      category: note.category,
      priority: priorityLabel[note.priority],
      priorityLevel: note.priority,
      status: statusLabel[note.status],
      scope: scopeLabel(note),
      author: note.user_profiles?.name ?? "Usuário",
      createdAt: fullDateTime(note.created_at) ?? "",
      dueAt: fullDateTime(note.due_at),
      resolvedAt: fullDateTime(note.resolved_at),
      printedAt: fullDateTime(new Date().toISOString()) ?? undefined,
    })
  )
}
