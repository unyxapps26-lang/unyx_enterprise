import { useMemo, useState } from "react"
import { CheckCircle2, Pencil, Plus, Trash2, XCircle } from "lucide-react"

import { useConfirmDialog } from "@/components/shared/ConfirmDialog"
import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FormError, SectionCard, ViewTabs, textareaClass } from "@/features/erp/ui"
import { localDateKey } from "@/features/operational/utils/operationalCalculations"
import { Pill } from "@/features/reports/reportKit"
import { useDeleteImoAction, useImoActions, useSaveImoAction } from "@/hooks/useImo"
import { formatDateBR, formatDateTimeBR } from "@/lib/format"
import type { ImoAction, ImoActionStatus } from "@/services/imoApi"

import { ActionDialog, type ActionDraft } from "./ActionDialog"
import {
  actionPriorityLabel,
  actionPriorityTone,
  actionStatusLabel,
  actionStatusTone,
  isActionOpen,
  isActionOverdue,
  nextActionStatuses,
} from "./imoLabels"
import { useBranchName, useCanManageBranch, useImoBranch } from "./imoScope"

type View = "open" | "verify" | "closed"

/** Mudança de estado que pede texto: evidência de conclusão ou motivo do cancelamento. */
type Pending = { action: ImoAction; to: ImoActionStatus } | null

function StatusTextDialog({ pending, onClose }: { pending: Pending; onClose: () => void }) {
  const save = useSaveImoAction()
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [openedFor, setOpenedFor] = useState<Pending>(null)
  if (pending !== openedFor) {
    setOpenedFor(pending)
    setText(pending?.to === "awaiting_verification" ? (pending.action.completion_evidence ?? "") : "")
    setError(null)
  }
  const isCancel = pending?.to === "cancelled"

  function submit() {
    if (!pending) return
    if (text.trim().length < 3) return setError(isCancel ? "Informe o motivo do cancelamento." : "Descreva a evidência de conclusão.")
    save.mutate(
      isCancel
        ? { id: pending.action.id, status: "cancelled", cancel_reason: text.trim() }
        : { id: pending.action.id, status: "awaiting_verification", completion_evidence: text.trim() },
      { onSuccess: onClose }
    )
  }

  return (
    <Dialog open={Boolean(pending)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isCancel ? "Cancelar ação" : "Enviar para verificação"}</DialogTitle>
        </DialogHeader>
        <Field label={isCancel ? "Motivo do cancelamento" : "Evidência de conclusão (o que foi feito e onde comprovar)"}>
          <textarea className={textareaClass} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <FormError message={error} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant={isCancel ? "destructive" : "default"} disabled={save.isPending} onClick={submit}>
            {isCancel ? "Cancelar ação" : "Enviar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Verificação de eficácia: concluir só quando o problema foi resolvido de fato. */
function VerifyDialog({ action, onClose }: { action: ImoAction | null; onClose: () => void }) {
  const save = useSaveImoAction()
  const [notes, setNotes] = useState("")
  const [openedFor, setOpenedFor] = useState<ImoAction | null>(null)
  if (action !== openedFor) {
    setOpenedFor(action)
    setNotes(action?.result_notes ?? "")
  }

  function decide(effective: boolean) {
    if (!action) return
    save.mutate(
      effective
        ? { id: action.id, effective: true, status: "done", result_notes: notes.trim() || null }
        : { id: action.id, effective: false, result_notes: notes.trim() || null },
      { onSuccess: onClose }
    )
  }

  return (
    <Dialog open={Boolean(action)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Verificar resultado</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <p className="font-medium">{action?.problem}</p>
          <p className="text-muted-foreground">Evidência: {action?.completion_evidence}</p>
        </div>
        <Field label="Resultado observado">
          <textarea className={textareaClass} rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <p className="text-xs text-muted-foreground">
          Marcar como feita não basta: confirme se o problema foi resolvido. Se não foi, a ação volta para “Em andamento”.
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => decide(false)}>
            <XCircle className="size-3.5" />
            Não resolveu
          </Button>
          <Button type="button" disabled={save.isPending} onClick={() => decide(true)}>
            <CheckCircle2 className="size-3.5" />
            Resolveu: concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ActionsTab() {
  const { branchId } = useImoBranch()
  const actions = useImoActions(branchId)
  const save = useSaveImoAction()
  const remove = useDeleteImoAction()
  const canManage = useCanManageBranch()
  const branchName = useBranchName()
  const { confirm, confirmDialog } = useConfirmDialog()
  const [view, setView] = useState<View>("open")
  const [draft, setDraft] = useState<ActionDraft | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [verifying, setVerifying] = useState<ImoAction | null>(null)
  const today = localDateKey()

  const all = useMemo(() => actions.data ?? [], [actions.data])
  const lists: Record<View, ImoAction[]> = {
    open: all.filter((a) => isActionOpen(a) && a.status !== "awaiting_verification"),
    verify: all.filter((a) => a.status === "awaiting_verification"),
    closed: all.filter((a) => !isActionOpen(a)),
  }
  const list = lists[view]

  function move(action: ImoAction, to: ImoActionStatus) {
    if (to === "awaiting_verification" || to === "cancelled") return setPending({ action, to })
    save.mutate({ id: action.id, status: to })
  }

  async function askDelete(action: ImoAction) {
    const ok = await confirm({ title: "Excluir ação?", description: action.problem, confirmLabel: "Excluir", destructive: true })
    if (ok) remove.mutate(action.id)
  }

  return (
    <div className="space-y-4">
      <ViewTabs<View>
        tabs={[
          { key: "open", label: "Em aberto", badge: lists.open.length },
          { key: "verify", label: "Aguardando verificação", badge: lists.verify.length },
          { key: "closed", label: "Encerradas" },
        ]}
        value={view}
        onChange={setView}
      />
      <SectionCard
        title="Plano de ação"
        footer={branchId ? `Filial: ${branchName(branchId)}` : "Todas as filiais"}
        actions={
          branchId && canManage(branchId) ? (
            <Button type="button" size="sm" onClick={() => setDraft({ mode: "new", branchId })}>
              <Plus className="size-3.5" />
              Nova ação
            </Button>
          ) : !branchId ? (
            <span className="text-xs text-muted-foreground">Escolha uma filial no topo para criar ações.</span>
          ) : null
        }
      >
        {actions.isLoading ? (
          <StateBlock type="loading" title="Carregando ações" />
        ) : actions.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={actions.error.message} />
        ) : list.length === 0 ? (
          <StateBlock title="Nenhuma ação aqui" description="As ações nascem das pendências da avaliação ou podem ser criadas à mão." />
        ) : (
          <ul className="divide-y">
            {list.map((action) => {
              const manage = canManage(action.branch_id)
              const overdue = isActionOverdue(action, today)
              return (
                <li key={action.id} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{action.problem}</span>
                      <Pill tone={actionStatusTone[action.status]}>{actionStatusLabel[action.status]}</Pill>
                      <Pill tone={actionPriorityTone[action.priority]}>{actionPriorityLabel[action.priority]}</Pill>
                      {overdue ? <Pill tone="danger">Prazo vencido</Pill> : null}
                      {action.effective === false ? <Pill tone="warning">Não resolveu na verificação</Pill> : null}
                    </div>
                    <p className="text-sm text-muted-foreground">{action.action}</p>
                    <p className="text-xs text-muted-foreground">
                      {action.responsible ?? "Sem responsável"} · prazo {formatDateBR(action.due_date)}
                      {!branchId ? ` · ${branchName(action.branch_id)}` : ""}
                      {action.requirement ? ` · ${action.requirement.code} ${action.requirement.title}` : ""}
                    </p>
                    {action.cancel_reason ? <p className="text-xs text-muted-foreground">Cancelada: {action.cancel_reason}</p> : null}
                    {action.completion_evidence && action.status !== "cancelled" ? (
                      <p className="text-xs text-muted-foreground">Evidência: {action.completion_evidence}</p>
                    ) : null}
                    {action.verified_at ? (
                      <p className="text-xs text-muted-foreground">
                        Verificada em {formatDateTimeBR(action.verified_at)}
                        {action.result_notes ? ` · ${action.result_notes}` : ""}
                      </p>
                    ) : null}
                  </div>
                  {manage ? (
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {action.status === "awaiting_verification" ? (
                        <Button type="button" size="sm" onClick={() => setVerifying(action)}>
                          Verificar resultado
                        </Button>
                      ) : null}
                      {nextActionStatuses(action.status)
                        .filter((to) => !(action.status === "awaiting_verification" && to === "in_progress"))
                        .map((to) => (
                          <Button
                            key={to}
                            type="button"
                            size="sm"
                            variant={to === "cancelled" ? "ghost" : "outline"}
                            disabled={save.isPending}
                            onClick={() => move(action, to)}
                          >
                            {to === "cancelled" ? "Cancelar" : actionStatusLabel[to]}
                          </Button>
                        ))}
                      {isActionOpen(action) ? (
                        <Button type="button" size="sm" variant="outline" aria-label="Editar" onClick={() => setDraft({ mode: "edit", action })}>
                          <Pencil className="size-3.5" />
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" variant="outline" aria-label="Excluir" onClick={() => void askDelete(action)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
      <ActionDialog draft={draft} onClose={() => setDraft(null)} />
      <StatusTextDialog pending={pending} onClose={() => setPending(null)} />
      <VerifyDialog action={verifying} onClose={() => setVerifying(null)} />
      {confirmDialog}
    </div>
  )
}
