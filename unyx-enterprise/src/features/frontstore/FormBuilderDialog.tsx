import { useState } from "react"
import type { FormEvent } from "react"
import { ChevronDown, LayoutTemplate, Plus, Trash2 } from "lucide-react"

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
import { Field } from "@/features/erp/ui"
import {
  useBranches,
  useCreateOperationalForm,
  useSectors,
  useUpdateOperationalForm,
} from "@/hooks/useUnyxData"
import type { OperationalForm } from "@/types/domain"
import {
  parseQuestion,
  questionKindLabels,
  serializeQuestion,
  type FormTemplate,
  type QuestionKind,
} from "./formQuestions"
import { FormTemplatePicker } from "./FormTemplatePicker"
import type { formPermissions } from "./formUtils"

type QuestionDraft = {
  id: string
  /** Rótulo salvo antes desta edição; usado para levar as respostas antigas junto. */
  originalLabel: string | null
  label: string
  kind: QuestionKind
  options: string
  required: boolean
}

let questionDraftSeq = 0

function toQuestionDraft(raw: string, keepOriginal: boolean): QuestionDraft {
  const parsed = parseQuestion(raw)
  return {
    id: `q${++questionDraftSeq}`,
    originalLabel: keepOriginal && parsed.label ? parsed.label : null,
    label: parsed.label,
    kind: parsed.kind,
    options: parsed.options.join(", "),
    required: parsed.required,
  }
}

function optionList(value: string) {
  return value.split(",").map((option) => option.trim()).filter(Boolean)
}

export function FormBuilderDialog({
  open,
  onOpenChange,
  editing,
  defaultBranchId,
  permissions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: OperationalForm | null
  defaultBranchId: string | null
  permissions: ReturnType<typeof formPermissions>
}) {
  const branches = useBranches()
  const createForm = useCreateOperationalForm()
  const updateForm = useUpdateOperationalForm()

  // Quem não é admin só grava na própria filial (a policy recusa "Toda empresa").
  const lockedBranchId = permissions.isAdmin ? null : permissions.ownBranchId
  const [form, setForm] = useState(() => ({
    branch_id: editing ? editing.branch_id ?? "" : lockedBranchId ?? defaultBranchId ?? "",
    sector_id: editing?.sector_id ?? "",
    title: editing?.title ?? "",
    description: editing?.description ?? "",
    category: editing?.category ?? "",
  }))
  const [questions, setQuestions] = useState<QuestionDraft[]>(() =>
    (editing?.questions ?? []).map((raw) => toQuestionDraft(raw, true))
  )
  const [error, setError] = useState("")
  // Formulário novo começa com a galeria aberta: o caminho mais rápido é partir de um modelo.
  const [showTemplates, setShowTemplates] = useState(!editing)
  const sectors = useSectors(form.branch_id || null)

  const branchOptions = (branches.data ?? [])
    .filter((branch) => !lockedBranchId || branch.id === lockedBranchId)
    .map((branch) => ({ value: branch.id, label: branch.name }))
  if (permissions.isAdmin) branchOptions.unshift({ value: "", label: "Toda empresa" })

  function updateQuestion(id: string, values: Partial<QuestionDraft>) {
    setQuestions((current) =>
      current.map((draft) => (draft.id === id ? { ...draft, ...values } : draft))
    )
  }

  function moveQuestion(id: string, direction: -1 | 1) {
    setQuestions((current) => {
      const index = current.findIndex((draft) => draft.id === id)
      const target = index + direction
      if (index === -1 || target < 0 || target >= current.length) return current
      const next = current.slice()
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  function applyTemplate(template: FormTemplate) {
    setForm((current) => ({
      ...current,
      title: current.title || template.title,
      category: template.category,
      description: template.description,
    }))
    setQuestions(template.questions.map((raw) => toQuestionDraft(raw, false)))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const filled = questions.filter((draft) => draft.label.trim())
    const labels = filled.map((draft) => draft.label.trim())
    if (!labels.length) {
      setError("Adicione ao menos uma pergunta.")
      return
    }
    if (new Set(labels).size !== labels.length) {
      setError("Há perguntas repetidas. Cada pergunta precisa de um texto diferente.")
      return
    }
    const invalidChoice = filled.find(
      (draft) => draft.kind === "choice" && optionList(draft.options).length < 2
    )
    if (invalidChoice) {
      setError(`"${invalidChoice.label}": informe ao menos duas opções separadas por vírgula.`)
      return
    }
    if (!permissions.isAdmin && !form.branch_id) {
      setError("Escolha a filial do formulário.")
      return
    }
    setError("")

    const values = {
      branch_id: form.branch_id || null,
      sector_id: form.sector_id || null,
      title: form.title,
      description: form.description || null,
      category: form.category || null,
      questions: filled.map((draft) =>
        serializeQuestion({
          label: draft.label,
          kind: draft.kind,
          options: optionList(draft.options),
          required: draft.required,
        })
      ),
    }

    const renamedQuestions = Object.fromEntries(
      filled
        .filter((draft) => draft.originalLabel && draft.originalLabel !== draft.label.trim())
        .map((draft) => [draft.originalLabel as string, draft.label.trim()])
    )

    try {
      if (editing) {
        await updateForm.mutateAsync({ formId: editing.id, values, renamedQuestions })
      } else {
        await createForm.mutateAsync(values)
      }
    } catch {
      return // o erro já aparece no aviso (toast)
    }
    onOpenChange(false)
  }

  const isSaving = createForm.isPending || updateForm.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar formulário" : "Novo formulário"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Filial">
              <Select
                value={form.branch_id}
                disabled={Boolean(lockedBranchId)}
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
          {lockedBranchId ? (
            <p className="-mt-2 text-xs text-muted-foreground">
              Formulários para toda a empresa são criados pelo administrador.
            </p>
          ) : null}

          <Field label="Título">
            <Input
              required
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Categoria">
              <Combobox
                value={form.category}
                placeholder="Atendimento, Fiscal, Operacional ou RH"
                suggestions={["Atendimento", "Fiscal", "Operacional", "RH"]}
                onValueChange={(value) => setForm((current) => ({ ...current, category: value }))}
              />
            </Field>
            <Field label="Descrição">
              <Input
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </Field>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Perguntas</span>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={showTemplates ? "default" : "outline"}
                  size="sm"
                  aria-expanded={showTemplates}
                  onClick={() => setShowTemplates((current) => !current)}
                >
                  <LayoutTemplate className="size-3.5" />
                  Modelos prontos
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuestions((current) => [...current, toQuestionDraft("", false)])}
                >
                  <Plus className="size-3.5" />
                  Pergunta
                </Button>
              </div>
            </div>

            {showTemplates ? (
              <FormTemplatePicker
                currentQuestionCount={questions.filter((draft) => draft.label.trim()).length}
                onApply={(template) => {
                  applyTemplate(template)
                  setShowTemplates(false)
                }}
                onClose={() => setShowTemplates(false)}
              />
            ) : questions.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-[color:var(--text-muted)]">
                Nenhuma pergunta. Adicione uma ou comece por um modelo pronto.
              </p>
            ) : null}

            <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
              {questions.map((draft, index) => (
                <div key={draft.id} className="space-y-2 rounded-lg border bg-[color:var(--bg-surface-soft)] p-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--bg-surface)] text-[10px] font-semibold ring-1 ring-[color:var(--border-soft)]">
                      {index + 1}
                    </span>
                    <Input
                      aria-label={`Pergunta ${index + 1}`}
                      placeholder="Texto da pergunta"
                      value={draft.label}
                      onChange={(event) => updateQuestion(draft.id, { label: event.target.value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Subir pergunta"
                      disabled={index === 0}
                      onClick={() => moveQuestion(draft.id, -1)}
                    >
                      <ChevronDown className="size-4 rotate-180" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Descer pergunta"
                      disabled={index === questions.length - 1}
                      onClick={() => moveQuestion(draft.id, 1)}
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remover pergunta"
                      onClick={() =>
                        setQuestions((current) => current.filter((item) => item.id !== draft.id))
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-7">
                    <Select
                      aria-label="Tipo de resposta"
                      className="w-44"
                      value={draft.kind}
                      onValueChange={(value) => updateQuestion(draft.id, { kind: value as QuestionKind })}
                      options={Object.entries(questionKindLabels).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                    />
                    {draft.kind === "choice" ? (
                      <Input
                        aria-label="Opções"
                        className="min-w-48 flex-1"
                        placeholder="Opções separadas por vírgula"
                        value={draft.options}
                        onChange={(event) => updateQuestion(draft.id, { options: event.target.value })}
                      />
                    ) : null}
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={draft.required}
                        onChange={(event) => updateQuestion(draft.id, { required: event.target.checked })}
                      />
                      Obrigatória
                    </label>
                    {draft.originalLabel && draft.label.trim() && draft.originalLabel !== draft.label.trim() ? (
                      <span className="text-[11px] text-muted-foreground">
                        Respostas antigas passam para o novo texto.
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando..." : "Salvar formulário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
