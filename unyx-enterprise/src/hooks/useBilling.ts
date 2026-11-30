import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useAuth } from "@/app/providers/auth-context"
import {
  adminApprovePayment,
  adminExtendTrial,
  adminListModuleGrants,
  adminListDeletedOrganizations,
  adminSetModuleGrant,
  adminListOrganizations,
  adminListPaymentRequests,
  adminRejectPayment,
  adminSetPlanPrice,
  adminUpdatePaymentSettings,
  createPaymentRequest,
  getBillingProfile,
  getEntitlements,
  getPaymentSettings,
  isPlatformAdmin,
  listPaymentRequests,
  listPlanCatalog,
  listPlanModules,
  saveBillingProfile,
  uploadPaymentProof,
  type PaymentRequestStatus,
  type PaymentSettings,
} from "@/services/billingApi"
import type { SubscriptionPlan } from "@/types/domain"

export function isOrgAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin"
}

// ---------------------------------------------------------------- empresa

export function useEntitlements() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ["entitlements", profile?.organization_id],
    queryFn: getEntitlements,
    enabled: Boolean(profile),
  })
}

export function usePlanCatalog() {
  return useQuery({ queryKey: ["plan-catalog"], queryFn: listPlanCatalog })
}

export function usePlanModules() {
  return useQuery({ queryKey: ["plan-modules"], queryFn: listPlanModules })
}

export function usePaymentRequests() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ["payment-requests", profile?.organization_id],
    queryFn: listPaymentRequests,
    enabled: Boolean(profile && isOrgAdminRole(profile.role)),
  })
}

export function usePaymentSettings() {
  return useQuery({ queryKey: ["payment-settings"], queryFn: getPaymentSettings })
}

export function useBillingProfile() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ["billing-profile", profile?.organization_id],
    queryFn: () => getBillingProfile(profile!.organization_id),
    enabled: Boolean(profile && isOrgAdminRole(profile.role)),
  })
}

async function invalidateBilling(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["entitlements"] }),
    queryClient.invalidateQueries({ queryKey: ["payment-requests"] }),
    queryClient.invalidateQueries({ queryKey: ["subscription"] }),
    queryClient.invalidateQueries({ queryKey: ["organization"] }),
  ])
}

export function useCreatePaymentRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (plan: SubscriptionPlan) => createPaymentRequest(plan),
    onSuccess: async () => {
      await invalidateBilling(queryClient)
      toast.success("Pagamento gerado. Pague o PIX e envie o comprovante.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useUploadPaymentProof() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { requestId: string; file: File }) =>
      uploadPaymentProof({ organizationId: profile!.organization_id, ...input }),
    onSuccess: async () => {
      await invalidateBilling(queryClient)
      toast.success("Comprovante enviado. A liberação é feita após a conferência.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useSaveBillingProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveBillingProfile,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["billing-profile"] })
      toast.success("Contato de cobrança salvo.")
    },
    onError: (error) => toast.error(error.message),
  })
}

// ---------------------------------------------------------------- plataforma

export function useIsPlatformAdmin() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ["platform-admin", profile?.auth_user_id],
    queryFn: isPlatformAdmin,
    enabled: Boolean(profile),
    staleTime: 10 * 60 * 1000,
  })
}

export function useAdminOrganizations(enabled: boolean) {
  return useQuery({
    queryKey: ["admin-organizations"],
    queryFn: adminListOrganizations,
    enabled,
  })
}

export function useAdminPaymentRequests(enabled: boolean, status?: PaymentRequestStatus | null) {
  return useQuery({
    queryKey: ["admin-payment-requests", status ?? "all"],
    queryFn: () => adminListPaymentRequests(status),
    enabled,
  })
}

async function invalidateAdmin(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin-organizations"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-payment-requests"] }),
  ])
}

export function useAdminReviewPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; approve: boolean; note?: string }) =>
      input.approve ? adminApprovePayment(input.id, input.note) : adminRejectPayment(input.id, input.note),
    onSuccess: async (_, input) => {
      await invalidateAdmin(queryClient)
      toast.success(input.approve ? "Pagamento aprovado e plano liberado." : "Pagamento recusado.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useAdminSetPlanPrice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { plan: SubscriptionPlan; priceCents: number }) =>
      adminSetPlanPrice(input.plan, input.priceCents),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["plan-catalog"] })
      toast.success("Preço atualizado.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useAdminUpdatePaymentSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PaymentSettings) => adminUpdatePaymentSettings(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payment-settings"] })
      toast.success("Dados do PIX atualizados.")
    },
    onError: (error) => toast.error(error.message),
  })
}

/** Uso x limite do plano. `reached` só bloqueia com a cobrança ligada (igual ao gatilho do banco). */
export function usePlanLimit(kind: "branches" | "employees") {
  const ent = useEntitlements().data
  const limit = ent?.limits?.[kind] ?? null
  const used = ent?.usage?.[kind] ?? 0
  return { used, limit, reached: Boolean(ent?.enforced && !ent.legacy && limit != null && used >= limit) }
}

export function useAdminModuleGrants(orgId: string | null) {
  return useQuery({
    queryKey: ["admin-module-grants", orgId],
    queryFn: () => adminListModuleGrants(orgId!),
    enabled: Boolean(orgId),
  })
}

export function useAdminExtendTrial() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { orgId: string; days: number; note?: string }) => adminExtendTrial(input.orgId, input.days, input.note),
    onSuccess: async (_, input) => {
      await queryClient.invalidateQueries({ queryKey: ["admin-organizations"] })
      toast.success(`Teste estendido em ${input.days} dia(s).`)
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useAdminSetModuleGrant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { orgId: string; moduleKey: string; granted: boolean }) =>
      adminSetModuleGrant(input.orgId, input.moduleKey, input.granted),
    onSuccess: async (_, input) => {
      await queryClient.invalidateQueries({ queryKey: ["admin-module-grants", input.orgId] })
      toast.success(input.granted ? "Módulo liberado para a empresa." : "Liberação removida.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useAdminDeletedOrganizations(enabled: boolean) {
  return useQuery({
    queryKey: ["admin-deleted-organizations"],
    queryFn: adminListDeletedOrganizations,
    enabled,
  })
}
