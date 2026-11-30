import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { deleteBranchOperationalSettings } from "@/services/settingsApi"

export function useResetBranchOperationalSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteBranchOperationalSettings,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["operational-settings"] })
      toast.success("A filial voltou a usar o padrão da organização.")
    },
    onError: (error) => toast.error(error.message),
  })
}
