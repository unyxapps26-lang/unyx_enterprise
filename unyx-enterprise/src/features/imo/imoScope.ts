import { useAuth } from "@/app/providers/auth-context"
import { useBranches } from "@/hooks/useUnyxData"
import { branchDisplayLabel } from "@/lib/branchLabels"
import { useAppStore } from "@/store/useAppStore"

/** Filial em foco: a escolhida no topo; quem não é dono/admin fica sempre na própria filial. */
export function useImoBranch() {
  const { profile } = useAuth()
  const selected = useAppStore((state) => state.selectedBranchId)
  const isOrgAdmin = profile?.role === "owner" || profile?.role === "admin"
  const branchId = isOrgAdmin ? selected : (profile?.branch_id ?? selected)
  return { branchId, isOrgAdmin }
}

/** Pode responder/gerenciar a filial (mesma regra de can_manage_branch no banco). */
export function useCanManageBranch() {
  const { profile } = useAuth()
  return (branchId: string | null | undefined) => {
    if (!profile || !branchId) return false
    if (profile.role === "owner" || profile.role === "admin") return true
    return (profile.role === "branch_manager" || profile.role === "supervisor") && profile.branch_id === branchId
  }
}

export function useBranchName() {
  const { data: branches = [] } = useBranches()
  return (branchId: string | null | undefined) => {
    const branch = branches.find((b) => b.id === branchId)
    return branch ? branchDisplayLabel(branch, branches) : "—"
  }
}
