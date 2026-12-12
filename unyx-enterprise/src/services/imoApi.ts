// IMO — Índice de Maturidade Operacional (supabase/imo_foundation.sql).
// Notas e alertas vêm prontos do banco (imo_assessment_summary): o app só mostra.

import { supabase } from "@/lib/supabase"

export type ImoDimension = "gestao" | "pessoas" | "processos" | "recursos" | "financeiro" | "qualidade" | "conformidade"
export type ImoPriority = "basic" | "essential" | "indispensable"
export type ImoApplicability = "mandatory" | "conditional" | "recommended" | "not_applicable"
export type ImoItemStatus = "not_implemented" | "partial" | "unproven" | "proven" | "monitored"
export type ImoClassification = "critical" | "low" | "developing" | "controlled" | "high"
export type ImoActionStatus = "open" | "planned" | "in_progress" | "awaiting_verification" | "done" | "cancelled"
export type ImoActionPriority = "low" | "medium" | "high" | "critical"

export interface ImoRequirement {
  id: string
  code: string
  dimension: ImoDimension
  area: string
  title: string
  description: string | null
  priority: ImoPriority
  applicability: Exclude<ImoApplicability, "not_applicable">
  critical: boolean
  app_route: string | null
  sort: number
}

export interface ImoMatrix {
  id: string
  code: string
  segment: string
  version: number
  title: string
  status: "draft" | "published" | "retired"
  changelog: string | null
  published_at: string | null
  created_at: string
}

export interface ImoAssessment {
  id: string
  organization_id: string
  branch_id: string
  matrix_id: string
  kind: "diagnostic" | "audit"
  title: string
  status: "in_progress" | "completed"
  structural_score: number | null
  classification: ImoClassification | null
  critical_count: number | null
  summary: ImoSummary | null
  started_at: string
  completed_at: string | null
  matrix?: Pick<ImoMatrix, "title" | "version"> | null
}

export interface ImoItem {
  id: string
  assessment_id: string
  branch_id: string
  requirement_id: string
  applicability: ImoApplicability
  status: ImoItemStatus | null
  notes: string | null
  responsible: string | null
  verified_on: string | null
  evidence_paths: string[]
  updated_at: string
  requirement: ImoRequirement
}

export interface ImoCriticalItem {
  requirement_id: string
  code: string
  title: string
  area: string
  status: ImoItemStatus | null
  score: number | null
}

export interface ImoSummary {
  total: number
  applicable: number
  not_applicable: number
  evaluated: number
  pending: number
  structural_score: number | null
  classification: ImoClassification | null
  by_priority: Partial<Record<ImoPriority, { score: number | null; evaluated: number }>>
  by_dimension: Partial<Record<ImoDimension, { score: number | null; applicable: number; evaluated: number }>>
  by_status: Partial<Record<ImoItemStatus, number>>
  critical: ImoCriticalItem[]
}

export interface ImoAction {
  id: string
  organization_id: string
  branch_id: string
  assessment_id: string | null
  requirement_id: string | null
  problem: string
  action: string
  priority: ImoActionPriority
  risk: string | null
  responsible: string | null
  due_date: string | null
  status: ImoActionStatus
  cancel_reason: string | null
  completion_evidence: string | null
  result_notes: string | null
  effective: boolean | null
  verified_at: string | null
  created_at: string
  requirement?: Pick<ImoRequirement, "code" | "title"> | null
}

export type ImoActionInput = Pick<
  ImoAction,
  | "problem"
  | "action"
  | "priority"
  | "risk"
  | "responsible"
  | "due_date"
  | "status"
  | "cancel_reason"
  | "completion_evidence"
  | "result_notes"
  | "effective"
>

export const IMO_EVIDENCE_BUCKET = "imo-evidence"

/** Mensagens das travas do banco em português claro. */
function friendly(message: string) {
  if (message.includes("imo_actions_check1")) return "Para enviar à verificação, descreva a evidência de conclusão."
  if (message.includes("imo_actions_check2")) return "Só conclua a ação depois de confirmar que ela resolveu o problema."
  if (message.includes("imo_actions_check")) return "Informe o motivo do cancelamento."
  return message
}

function raise(error: { message: string } | null) {
  if (error) throw new Error(friendly(error.message))
}

export async function listAssessments(branchId: string | null) {
  let query = supabase
    .from("imo_assessments")
    .select("*, matrix:imo_matrices(title, version)")
    .order("started_at", { ascending: false })
  if (branchId) query = query.eq("branch_id", branchId)
  const { data, error } = await query
  raise(error)
  return (data ?? []) as ImoAssessment[]
}

export async function getAssessment(id: string) {
  const { data, error } = await supabase
    .from("imo_assessments")
    .select("*, matrix:imo_matrices(title, version)")
    .eq("id", id)
    .maybeSingle()
  raise(error)
  return data as ImoAssessment | null
}

export async function listAssessmentItems(assessmentId: string) {
  const { data, error } = await supabase
    .from("imo_assessment_items")
    .select("*, requirement:imo_requirements(*)")
    .eq("assessment_id", assessmentId)
  raise(error)
  return ((data ?? []) as ImoItem[]).sort((a, b) => a.requirement.sort - b.requirement.sort)
}

export async function getAssessmentSummary(assessmentId: string) {
  const { data, error } = await supabase.rpc("imo_assessment_summary", { p_assessment: assessmentId })
  raise(error)
  return data as ImoSummary
}

export async function startAssessment(branchId: string, kind: ImoAssessment["kind"], title?: string) {
  const { data, error } = await supabase.rpc("imo_start_assessment", {
    p_branch: branchId,
    p_kind: kind,
    p_title: title?.trim() || null,
  })
  raise(error)
  return data as string
}

export async function completeAssessment(assessmentId: string) {
  const { data, error } = await supabase.rpc("imo_complete_assessment", { p_assessment: assessmentId })
  raise(error)
  return data as ImoSummary
}

export async function deleteAssessment(assessmentId: string) {
  const { error } = await supabase.from("imo_assessments").delete().eq("id", assessmentId)
  raise(error)
}

export type ImoItemPatch = Partial<
  Pick<ImoItem, "applicability" | "status" | "notes" | "responsible" | "verified_on" | "evidence_paths">
>

export async function updateAssessmentItem(id: string, patch: ImoItemPatch) {
  const { error } = await supabase.from("imo_assessment_items").update(patch).eq("id", id)
  raise(error)
}

export async function uploadEvidence(item: Pick<ImoItem, "id" | "assessment_id" | "branch_id">, orgId: string, file: File) {
  const safeName = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80)
  const path = `${orgId}/${item.branch_id}/${item.assessment_id}/${item.id}-${Date.now()}-${safeName}`
  const { error } = await supabase.storage.from(IMO_EVIDENCE_BUCKET).upload(path, file, { upsert: false })
  raise(error)
  return path
}

export async function evidenceUrl(path: string) {
  const { data, error } = await supabase.storage.from(IMO_EVIDENCE_BUCKET).createSignedUrl(path, 300)
  raise(error)
  if (!data) throw new Error("Não foi possível abrir o arquivo.")
  return data.signedUrl
}

export async function removeEvidence(path: string) {
  const { error } = await supabase.storage.from(IMO_EVIDENCE_BUCKET).remove([path])
  raise(error)
}

export async function listActions(branchId: string | null) {
  let query = supabase
    .from("imo_actions")
    .select("*, requirement:imo_requirements(code, title)")
    .order("created_at", { ascending: false })
  if (branchId) query = query.eq("branch_id", branchId)
  const { data, error } = await query
  raise(error)
  return (data ?? []) as ImoAction[]
}

export async function saveAction(
  input: Partial<ImoActionInput> & { id?: string; branch_id?: string; organization_id?: string; assessment_id?: string | null; requirement_id?: string | null }
) {
  const { id, ...values } = input
  const query = id
    ? supabase.from("imo_actions").update(values).eq("id", id)
    : supabase.from("imo_actions").insert(values)
  const { error } = await query
  raise(error)
}

export async function deleteAction(id: string) {
  const { error } = await supabase.from("imo_actions").delete().eq("id", id)
  raise(error)
}
