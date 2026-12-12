import { useState } from "react"
import type { FormEvent } from "react"

import { useAuth } from "@/app/providers/auth-context"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FormError, textareaClass } from "@/features/erp/ui"
import { useSaveImoAction } from "@/hooks/useImo"
import type { ImoAction, ImoActionPriority } from "@/services/imoApi"

import { actionPriorityLabel } from "./imoLabels"

/** O que abre o diálogo: ação existente ou rascunho (vindo de um requisito, por exemplo). */
export type ActionDraft =
  | { mode: "edit"; action: ImoAction }
  | {
      mode: "new"
      branchId: string
      assessmentId?: string | null
      requirementId?: string | null
      problem?: string
      priority?: ImoActionPriority
    }

const priorityOptions = (Object.keys(actionPriorityLabel) as ImoActionPriority[]).map((value) => ({
  value,
  label: actionPriorityLabel[value],
}))

function initialForm(draft: ActionDraft | null) {
  if (draft?.mode === "edit") {
    const a = draft.action
    return {
      problem: a.problem,
      action: a.action,
      priority: a.priority,
      risk: a.risk ?? "",
      responsible: a.responsible ?? "",
      due_date: a.due_date ?? "",
    }
  }
  return {
    problem: draft?.problem ?? "",
    action: "",
    priority: draft?.priority ?? ("medium" as ImoActionPriority),
    risk: "",
    responsible: "",
    due_date: "",
  }
}

export function ActionDialog({ draft, onClose }: { draft: ActionDraft | null; onClose: () => void }) {
  const { profile } = useAuth()
  const save = useSaveImoAction()
  const [form, setForm] = useState(() => initialForm(draft))
  const [openedFor, setOpenedFor] = useState(draft)
  const [error, setError] = useState<string | null>(null)

  if (draft !== openedFor) {
    setOpenedFor(draft)
    setForm(initialForm(draft))
    setError(null)
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.problem.trim().length < 3) return setError("Descreva o problema identificado.")
    if (form.action.trim().length < 3) return setError("Descreva a ação necessária.")
    if (!form.responsible.trim()) return setError("Informe o responsável.")
    if (!form.due_date) return setError("Informe o prazo.")
    const values = {
      problem: form.problem.trim(),
      action: form.action.trim(),
      priority: form.priority,
      risk: form.risk.trim() || null,
      responsible: form.responsible.trim(),
      due_date: form.due_date,
    }
    if (draft?.mode === "edit") {
      save.mutate({ id: draft.action.id, ...values }, { onSuccess: onClose })
    } else if (draft && profile) {
      save.mutate(
        {
          ...values,
          organization_id: profile.organization_id,
          branch_id: draft.branchId,
          assessment_id: draft.assessmentId ?? null,
          requirement_id: draft.requirementId ?? null,
        },
        { onSuccess: onClose }
      )
    }
  }

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{draft?.mode === "edit" ? "Editar ação" : "Nova ação"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={submit}>
          <Field label="Problema identificado">
            <textarea className={textareaClass} rows={2} maxLength={500} value={form.problem} onChange={(e) => set("problem", e.target.value)} />
          </Field>
          <Field label="Ação necessária">
            <textarea className={textareaClass} rows={3} maxLength={1000} value={form.action} onChange={(e) => set("action", e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Prioridade">
              <Select aria-label="Prioridade" value={form.priority} onValueChange={(v) => set("priority", v as ImoActionPriority)} options={priorityOptions} />
            </Field>
            <Field label="Prazo">
              <Input type="date" value={form.due_date} onChange={(e) => set("due_date", e.target.value)} />
            </Field>
            <Field label="Responsável">
              <Input maxLength={120} value={form.responsible} onChange={(e) => set("responsible", e.target.value)} />
            </Field>
            <Field label="Risco associado (opcional)">
              <Input maxLength={500} value={form.risk} onChange={(e) => set("risk", e.target.value)} />
            </Field>
          </div>
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar ação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
