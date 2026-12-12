import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useAuth } from "@/app/providers/auth-context"
import {
  completeAssessment,
  deleteAction,
  deleteAssessment,
  getAssessment,
  getAssessmentSummary,
  listActions,
  listAssessmentItems,
  listAssessments,
  saveAction,
  startAssessment,
  updateAssessmentItem,
  type ImoAssessment,
  type ImoItemPatch,
} from "@/services/imoApi"

const KEY = "imo"

export function useImoAssessments(branchId: string | null) {
  const { profile } = useAuth()
  return useQuery({
    queryKey: [KEY, "assessments", profile?.organization_id, branchId],
    queryFn: () => listAssessments(branchId),
    enabled: Boolean(profile),
  })
}

export function useImoAssessment(id: string | null) {
  return useQuery({
    queryKey: [KEY, "assessment", id],
    queryFn: () => getAssessment(id as string),
    enabled: Boolean(id),
  })
}

export function useImoItems(assessmentId: string | null) {
  return useQuery({
    queryKey: [KEY, "items", assessmentId],
    queryFn: () => listAssessmentItems(assessmentId as string),
    enabled: Boolean(assessmentId),
  })
}

export function useImoSummary(assessmentId: string | null) {
  return useQuery({
    queryKey: [KEY, "summary", assessmentId],
    queryFn: () => getAssessmentSummary(assessmentId as string),
    enabled: Boolean(assessmentId),
  })
}

export function useImoActions(branchId: string | null) {
  const { profile } = useAuth()
  return useQuery({
    queryKey: [KEY, "actions", profile?.organization_id, branchId],
    queryFn: () => listActions(branchId),
    enabled: Boolean(profile),
  })
}

function useInvalidateImo() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: [KEY] })
}

export function useStartAssessment() {
  const invalidate = useInvalidateImo()
  return useMutation({
    mutationFn: (input: { branchId: string; kind: ImoAssessment["kind"]; title?: string }) =>
      startAssessment(input.branchId, input.kind, input.title),
    onSuccess: async () => {
      await invalidate()
      toast.success("Avaliação iniciada.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useCompleteAssessment() {
  const invalidate = useInvalidateImo()
  return useMutation({
    mutationFn: (id: string) => completeAssessment(id),
    onSuccess: async () => {
      await invalidate()
      toast.success("Avaliação concluída.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useDeleteAssessment() {
  const invalidate = useInvalidateImo()
  return useMutation({
    mutationFn: (id: string) => deleteAssessment(id),
    onSuccess: async () => {
      await invalidate()
      toast.success("Avaliação excluída.")
    },
    onError: (error) => toast.error(error.message),
  })
}

/** Salva uma resposta. Atualiza a lista na hora e recalcula o resumo no banco. */
export function useUpdateImoItem(assessmentId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; patch: ImoItemPatch }) => updateAssessmentItem(input.id, input.patch),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY, "items", assessmentId] }),
        queryClient.invalidateQueries({ queryKey: [KEY, "summary", assessmentId] }),
      ])
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useSaveImoAction() {
  const invalidate = useInvalidateImo()
  return useMutation({
    mutationFn: saveAction,
    onSuccess: async (_, input) => {
      await invalidate()
      toast.success(input.id ? "Ação atualizada." : "Ação criada.")
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useDeleteImoAction() {
  const invalidate = useInvalidateImo()
  return useMutation({
    mutationFn: deleteAction,
    onSuccess: async () => {
      await invalidate()
      toast.success("Ação excluída.")
    },
    onError: (error) => toast.error(error.message),
  })
}
