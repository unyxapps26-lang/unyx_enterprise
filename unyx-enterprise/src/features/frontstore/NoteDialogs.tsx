import { useState } from "react"
import type { FormEvent } from "react"
import { CheckCircle2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Combobox, Select } from "@/components/ui/select"
import { Field, FormError, textareaClass } from "@/features/erp/ui"
import {
  useBranches,
  useCreateOperationalNote,
  useSectors,
  useUpdateOperationalNote,
} from "@/hooks/useUnyxData"
import type {
  OperationalNote,
  OperationalNoteStatus,
  OperationalSupportPriority,
} from "@/types/domain"
import {
  fromDatetimeLocal,
  priorityLabel,
  statusLabel,
  toDatetimeLocal,
  type notePermissions,
} from "./noteUtils"

export function NoteDialog({
  editing,
  boardBranchId,
  permissions,
  categories,
  onClose,
}: {
  editing: OperationalNote | null
  boardBranchId: string
  permissions: ReturnType<typeof notePermissions>
  categories: string[]
  onClose: () => void
}) {
  const branches = useBranches()
  const createNote = useCreateOperationalNote()
  const updateNote = useUpdateOperationalNote()
  const [error, setError] = useState("")
  const [form, setForm] = useState(() => ({
    branch_id: editing ? editing.branch_id ?? "" : permissions.ownBranchId ?? boardBranchId,
    sector_id: editing?.sector_id ?? "",
    title: editing?.title ?? "",
    content: editing?.content ?? "",
    category: editing?.category ?? "",
    priority: editing?.priority ?? ("normal" as OperationalSupportPriority),
    status: editing?.status ?? ("open" as OperationalNoteStatus),
    due_at: toDatetimeLocal(editing?.due_at ?? null),
    resolution_note: editing?.resolution_note ?? "",
  }))
  const sectors = useSectors(form.branch_id || null)

  // Cada anotação é de uma filial. Só as antigas, sem filial, mantêm "Toda empresa".
  const branchOptions = (branches.data ?? [])
    .filter((branch) => permissions.isAdmin || branch.id === permissions.ownBranchId)
    .map((branch) => ({ value: branch.id, label: branch.name }))
  if (editing && !editing.branch_id) branchOptions.unshift({ value: "", label: "Toda empresa (antiga)" })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.branch_id && !(editing && !editing.branch_id)) {
      setError("Escolha a filial da anotação.")
      return
    }
    const dueAt = fromDatetimeLocal(form.due_at)
    const dueChanged = dueAt !== (editing?.due_at ? new Date(editing.due_at).toISOString() : null)
    if (dueAt && dueChanged && new Date(dueAt).getTime() < Date.now()) {
      setError("O prazo já passou. Escolha uma data e hora futuras.")
      return
    }
    setError("")

    const values = {
      branch_id: form.branch_id || null,
      sector_id: form.sector_id || null,
      title: form.title,
      content: form.content,
      category: form.category.trim() || null,
      priority: form.priority,
      due_at: dueAt,
    }
    try {
      if (editing) {
        await updateNote.mutateAsync({
          noteId: editing.id,
          values: {
            ...values,
            status: form.status,
            ...(form.status === "resolved" ? { resolution_note: form.resolution_note } : {}),
          },
        })
      } else {
        await createNote.mutateAsync({ ...values, status: "open" })
      }
    } catch {
      return // o aviso já aparece no canto da tela; o que foi digitado continua aqui
    }
    onClose()
  }

  const isPending = createNote.isPending || updateNote.isPending

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar anotação" : "Nova anotação"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Filial">
              <Select
                value={form.branch_id}
                disabled={!permissions.isAdmin}
                placeholder="Selecione a filial"
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, branch_id: value, sector_id: "" }))
                }
                options={branchOptions}
              />
            </Field>
            <Field label="Setor">
              <Select
                disabled={!form.branch_id}
                value={form.sector_id}
                onValueChange={(value) => setForm((current) => ({ ...current, sector_id: value }))}
                options={[
                  { value: "", label: "Todos setores" },
                  ...(sectors.data ?? []).map((sector) => ({ value: sector.id, label: sector.name })),
                ]}
              />
            </Field>
          </div>

          <Field label="Título">
            <Input
              required
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            />
          </Field>

          <Field label="Conteúdo">
            <textarea
              required
              className={textareaClass}
              value={form.content}
              onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
            />
          </Field>

          <div className={editing ? "grid gap-3 sm:grid-cols-4" : "grid gap-3 sm:grid-cols-3"}>
            <Field label="Categoria">
              <Combobox
                value={form.category}
                placeholder="Caixa, ruptura..."
                suggestions={categories}
                onValueChange={(value) => setForm((current) => ({ ...current, category: value }))}
              />
            </Field>
            <Field label="Prioridade">
              <Select
                value={form.priority}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, priority: value as OperationalSupportPriority }))
                }
                options={(Object.keys(priorityLabel) as OperationalSupportPriority[]).map((priority) => ({
                  value: priority,
                  label: priorityLabel[priority],
                }))}
              />
            </Field>
            {editing ? (
              <Field label="Status">
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, status: value as OperationalNoteStatus }))
                  }
                  options={(Object.keys(statusLabel) as OperationalNoteStatus[]).map((status) => ({
                    value: status,
                    label: statusLabel[status],
                  }))}
                />
              </Field>
            ) : null}
            <Field label="Prazo">
              <Input
                type="datetime-local"
                value={form.due_at}
                onChange={(event) => setForm((current) => ({ ...current, due_at: event.target.value }))}
              />
            </Field>
          </div>

          {editing && form.status === "resolved" ? (
            <Field label="Solução (o que foi feito)">
              <textarea
                className={textareaClass}
                value={form.resolution_note}
                onChange={(event) =>
                  setForm((current) => ({ ...current, resolution_note: event.target.value }))
                }
              />
            </Field>
          ) : null}

          <FormError message={error} />

          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Salvando..." : "Salvar anotação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Ao resolver, pergunta o que foi feito: é o que o fiscal do próximo turno precisa saber. */
export function ResolveNoteDialog({
  note,
  onClose,
}: {
  note: OperationalNote
  onClose: () => void
}) {
  const updateNote = useUpdateOperationalNote()
  const [text, setText] = useState("")

  async function confirm() {
    try {
      await updateNote.mutateAsync({
        noteId: note.id,
        values: { status: "resolved", resolution_note: text },
      })
    } catch {
      return
    }
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolver anotação</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">"{note.title}"</p>
        <Field label="O que foi feito? (opcional)">
          <textarea
            autoFocus
            className={textareaClass}
            placeholder="Ex.: troco reposto pela tesouraria às 14h."
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={updateNote.isPending} onClick={() => void confirm()}>
            <CheckCircle2 className="size-4" />
            {updateNote.isPending ? "Salvando..." : "Marcar como resolvida"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
