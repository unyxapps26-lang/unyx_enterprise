// Configurações e perfil (código novo fora do unyxApi.ts).
import { supabase } from "@/lib/supabase"

function raise(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

/** A filial deixa de ter regras próprias e volta a usar o padrão da organização. */
export async function deleteBranchOperationalSettings(branchId: string) {
  const { error } = await supabase.from("operational_settings").delete().eq("branch_id", branchId)
  raise(error)
}

/** Confere a senha atual antes de trocar (protege sessão aberta em computador compartilhado). */
export async function verifyCurrentPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error("Senha atual incorreta.")
}
