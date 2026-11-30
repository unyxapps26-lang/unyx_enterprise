// Templates de cartaz compartilhados com uma filial (tabela poster_shared_templates).
// Filiais não se misturam: cada filial vê só os seus; admin escolhe uma filial por vez.

import type { UserRole } from "@/types/domain"

export const SHARED_TEMPLATE_PREFIX = "shared:"

export type SharedTemplateLayout = {
  styles?: unknown
  customElements?: unknown
  layerOrder?: string[]
  priceCentsReduced?: boolean
}

export type SharedTemplateRow = {
  id: string
  organization_id: string
  branch_id: string
  name: string
  image_path: string
  width: number
  height: number
  layout: SharedTemplateLayout
  created_by: string | null
  created_at: string
  updated_at: string
}

export function sharedTemplateId(rowId: string) {
  return `${SHARED_TEMPLATE_PREFIX}${rowId}`
}

export function isSharedTemplateId(templateId: string | null | undefined) {
  return Boolean(templateId?.startsWith(SHARED_TEMPLATE_PREFIX))
}

const ADMIN_ROLES: UserRole[] = ["owner", "admin"]
const BRANCH_MANAGERS: UserRole[] = ["branch_manager", "supervisor"]

/** Mesma regra do RLS: admin em qualquer filial; gerente/supervisor só na própria. */
export function sharedTemplatePermissions(profile: { role: UserRole; branch_id: string | null } | null) {
  const isAdmin = Boolean(profile && ADMIN_ROLES.includes(profile.role))
  const ownBranchId = profile?.branch_id ?? null
  return {
    isAdmin,
    ownBranchId,
    canManage: (branchId: string | null) =>
      Boolean(branchId) &&
      (isAdmin || (Boolean(profile && BRANCH_MANAGERS.includes(profile.role)) && branchId === ownBranchId)),
  }
}

/** Filial cujos templates aparecem: admin usa a escolhida; os demais, a própria. */
export function sharedTemplatesBranchId(input: {
  isAdmin: boolean
  ownBranchId: string | null
  selectedBranchId: string | null
  pickedBranchId: string | null
  firstBranchId: string | null
}) {
  if (!input.isAdmin) return input.ownBranchId
  return input.selectedBranchId || input.pickedBranchId || input.firstBranchId
}

function isMissingTable(error: { code?: string; message?: string } | null) {
  if (!error) return false
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.toLowerCase().includes("poster_shared_templates"))
  )
}

/** `null` quando a tabela ainda não existe no banco (SQL não aplicado). */
export async function listSharedTemplates(organizationId: string, branchId: string) {
  const { supabase } = await import("@/lib/supabase")
  const { data, error } = await supabase
    .from("poster_shared_templates" as never)
    .select("*")
    .eq("organization_id" as never, organizationId)
    .eq("branch_id" as never, branchId)
    .order("name" as never)
  if (isMissingTable(error)) return null
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as SharedTemplateRow[]
}

export async function createSharedTemplate(input: Omit<SharedTemplateRow, "id" | "created_at" | "updated_at">) {
  const { supabase } = await import("@/lib/supabase")
  const { data, error } = await supabase
    .from("poster_shared_templates" as never)
    .insert(input as never)
    .select("*")
    .single()
  if (isMissingTable(error)) {
    throw new Error("Templates da filial ainda não configurados no banco (falta rodar o SQL).")
  }
  if (error) throw new Error(error.message)
  return data as unknown as SharedTemplateRow
}

export async function updateSharedTemplateLayout(id: string, layout: SharedTemplateLayout) {
  const { supabase } = await import("@/lib/supabase")
  const { error } = await supabase
    .from("poster_shared_templates" as never)
    .update({ layout, updated_at: new Date().toISOString() } as never)
    .eq("id" as never, id)
  if (error) throw new Error(error.message)
}

export async function deleteSharedTemplate(row: Pick<SharedTemplateRow, "id" | "image_path">) {
  const { supabase } = await import("@/lib/supabase")
  const { error } = await supabase.from("poster_shared_templates" as never).delete().eq("id" as never, row.id)
  if (error) throw new Error(error.message)
  // A imagem pode estar em uso por outro template da filial com o mesmo conteúdo (mesmo hash).
  const { count } = await supabase
    .from("poster_shared_templates" as never)
    .select("id", { count: "exact", head: true })
    .eq("image_path" as never, row.image_path)
  if (!count) await supabase.storage.from("poster-assets").remove([row.image_path])
}
