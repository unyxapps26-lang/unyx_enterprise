import { useCallback, useRef, useState } from "react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export type ConfirmOptions = {
  title: string
  description?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Ação que apaga ou descarta algo: botão de confirmar em vermelho. */
  destructive?: boolean
}

type PendingConfirm = ConfirmOptions & { resolve: (value: boolean) => void }

/**
 * Confirmação no visual do app, no lugar de `window.confirm`.
 * Uso: `const { confirm, confirmDialog } = useConfirmDialog()`; renderize `confirmDialog`
 * e aguarde `await confirm({ title: "Excluir?" })`, que resolve `true` só ao confirmar.
 */
export function useConfirmDialog() {
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const pendingRef = useRef<PendingConfirm | null>(null)

  const close = useCallback((value: boolean) => {
    pendingRef.current?.resolve(value)
    pendingRef.current = null
    setPending(null)
  }, [])

  const confirm = useCallback((options: ConfirmOptions) => {
    // Uma confirmação aberta e outra pedida: a anterior conta como cancelada.
    pendingRef.current?.resolve(false)
    return new Promise<boolean>((resolve) => {
      const next = { ...options, resolve }
      pendingRef.current = next
      setPending(next)
    })
  }, [])

  const confirmDialog = (
    <Dialog open={pending !== null} onOpenChange={(open) => (open ? null : close(false))}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{pending?.title}</DialogTitle>
          {pending?.description ? <DialogDescription>{pending.description}</DialogDescription> : null}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {pending?.cancelLabel ?? "Cancelar"}
          </Button>
          <Button
            autoFocus
            variant={pending?.destructive ? "destructive" : "default"}
            onClick={() => close(true)}
          >
            {pending?.confirmLabel ?? "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { confirm, confirmDialog }
}
