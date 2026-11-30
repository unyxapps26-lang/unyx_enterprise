import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Printer,
  Save,
  Search,
  Send,
} from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { textareaClass } from "@/features/erp/ui"
import { useEmployees, useSubmitOperationalFormResponse } from "@/hooks/useUnyxData"
import { cn } from "@/lib/utils"
import type { OperationalForm } from "@/types/domain"
import { buildFormHtml, printHtml } from "./formPrint"
import { RATING_VALUES, parseQuestion } from "./formQuestions"
import {
  categoryFilters,
  categoryGroup,
  fieldKind,
  isValidAnswer,
  normalizeAnswer,
  normalizeText,
  printableForm,
  scopeLabel,
  type CategoryKey,
} from "./formUtils"
import type { useFormResponseDrafts } from "./useFormResponseDrafts"

type FormSort = "name" | "responses" | "recent"
type Drafts = ReturnType<typeof useFormResponseDrafts>

const FORMS_PER_PAGE = 6
const STEP_LABELS = ["Dados iniciais", "Complemento", "Confirmação"]

export function CategoryIcon({ form, className }: { form: OperationalForm; className?: string }) {
  const category = categoryGroup(form)
  const Icon = category.icon
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg text-white",
        category.iconTone,
        className
      )}
    >
      <Icon className="size-4" />
    </span>
  )
}

function timeLabel(value: string | null | undefined) {
  if (!value) return "--:--"
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export function FormRespondPanel({
  forms,
  responsesByFormId,
  latestByFormId,
  drafts,
  branchId,
  canManage,
  onEdit,
  onShowModel,
}: {
  forms: OperationalForm[]
  responsesByFormId: Map<string, number>
  latestByFormId: Map<string, string>
  drafts: Drafts
  branchId: string | null
  canManage: (form: OperationalForm) => boolean
  onEdit: (form: OperationalForm) => void
  onShowModel: (form: OperationalForm) => void
}) {
  const [searchText, setSearchText] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | "all">("all")
  const [sortBy, setSortBy] = useState<FormSort>("name")
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedFormId, setSelectedFormId] = useState("")

  const filteredForms = useMemo(() => {
    const query = normalizeText(searchText.trim())
    return forms
      .filter((item) => {
        if (categoryFilter !== "all" && categoryGroup(item).key !== categoryFilter) return false
        if (!query) return true
        return normalizeText(
          [item.title, item.category, item.description, scopeLabel(item), ...item.questions].join(" ")
        ).includes(query)
      })
      .sort((left, right) => {
        if (sortBy === "responses") {
          const difference =
            (responsesByFormId.get(right.id) ?? 0) - (responsesByFormId.get(left.id) ?? 0)
          if (difference !== 0) return difference
        }
        if (sortBy === "recent") {
          const difference =
            new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
          if (difference !== 0) return difference
        }
        return left.title.localeCompare(right.title, "pt-BR")
      })
  }, [categoryFilter, forms, responsesByFormId, searchText, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredForms.length / FORMS_PER_PAGE))
  const visiblePage = Math.min(currentPage, totalPages)
  const paginatedForms = filteredForms.slice(
    (visiblePage - 1) * FORMS_PER_PAGE,
    visiblePage * FORMS_PER_PAGE
  )
  // As respostas em andamento ficam guardadas por formulário: filtrar ou paginar
  // pode trocar o formulário exibido sem apagar nada.
  const selectedForm =
    paginatedForms.find((item) => item.id === selectedFormId) ?? paginatedForms[0] ?? null

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[23rem_minmax(0,1fr)]">
      <section className="overflow-hidden rounded-lg border bg-[color:var(--bg-surface)] shadow-sm">
        <div className="space-y-2 border-b p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                value={searchText}
                placeholder="Buscar formulário..."
                aria-label="Buscar formulário"
                onChange={(event) => {
                  setSearchText(event.target.value)
                  setCurrentPage(1)
                }}
              />
            </label>
            <label className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Select
                className="pl-8"
                value={sortBy}
                aria-label="Ordenar formulários"
                onValueChange={(value) => {
                  setSortBy(value as FormSort)
                  setCurrentPage(1)
                }}
                options={[
                  { value: "name", label: "A-Z" },
                  { value: "responses", label: "Mais usados" },
                  { value: "recent", label: "Recentes" },
                ]}
              />
            </label>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {categoryFilters.map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={categoryFilter === key ? "default" : "outline"}
                className="h-7 shrink-0 rounded-md px-2.5 text-[11px]"
                onClick={() => {
                  setCategoryFilter(key)
                  setCurrentPage(1)
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {filteredForms.length === 0 ? (
          <StateBlock
            className="min-h-52"
            title={forms.length === 0 ? "Nenhum formulário" : "Nenhum resultado"}
            description={
              forms.length === 0
                ? "Cadastre o primeiro modelo para iniciar."
                : "Revise a busca ou a categoria selecionada."
            }
          />
        ) : (
          <div className="space-y-1.5 p-2">
            {paginatedForms.map((item) => {
              const category = categoryGroup(item)
              const inProgress = drafts.hasProgress(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg border p-2 text-left transition-colors",
                    selectedForm?.id === item.id
                      ? "border-primary bg-primary/5 ring-1 ring-primary/10"
                      : "border-[color:var(--border-soft)] hover:bg-[color:var(--bg-surface-soft)]"
                  )}
                  onClick={() => setSelectedFormId(item.id)}
                >
                  <CategoryIcon form={item} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 truncate text-xs font-semibold">{item.title}</span>
                      <Badge variant="outline" className={cn("h-4 shrink-0 px-1 text-[9px]", category.badgeClass)}>
                        {category.label}
                      </Badge>
                    </div>
                    <div className="mt-1 flex gap-1.5 text-[10px] text-muted-foreground">
                      <span>{item.questions.length} perguntas</span>
                      <span>{responsesByFormId.get(item.id) ?? 0} respostas</span>
                      {inProgress ? <span className="font-medium text-amber-600 dark:text-amber-400">Em andamento</span> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
                    <span title="Última resposta">{timeLabel(latestByFormId.get(item.id))}</span>
                    <ChevronRight className="size-3.5" />
                  </div>
                </button>
              )
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-[10px] text-muted-foreground">
          <span>
            {filteredForms.length === 0
              ? "Nenhum formulário"
              : `${(visiblePage - 1) * FORMS_PER_PAGE + 1}-${Math.min(
                  visiblePage * FORMS_PER_PAGE,
                  filteredForms.length
                )} de ${filteredForms.length}`}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-7"
              disabled={visiblePage <= 1}
              aria-label="Página anterior"
              onClick={() => setCurrentPage(Math.max(1, visiblePage - 1))}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-12 text-center text-xs font-medium text-foreground">
              {visiblePage} / {totalPages}
            </span>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-7"
              disabled={visiblePage >= totalPages}
              aria-label="Próxima página"
              onClick={() => setCurrentPage(Math.min(totalPages, visiblePage + 1))}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </section>

      <section className="min-w-0 overflow-hidden rounded-lg border bg-[color:var(--bg-surface)] shadow-sm">
        {!selectedForm ? (
          <StateBlock className="min-h-96" title="Selecione um formulário" />
        ) : (
          <ResponseForm
            key={selectedForm.id}
            form={selectedForm}
            drafts={drafts}
            branchId={branchId}
            canManage={canManage(selectedForm)}
            onEdit={() => onEdit(selectedForm)}
            onShowModel={() => onShowModel(selectedForm)}
          />
        )}
      </section>
    </div>
  )
}

function ResponseForm({
  form,
  drafts,
  branchId,
  canManage,
  onEdit,
  onShowModel,
}: {
  form: OperationalForm
  drafts: Drafts
  branchId: string | null
  canManage: boolean
  onEdit: () => void
  onShowModel: () => void
}) {
  const employees = useEmployees()
  const submitResponse = useSubmitOperationalFormResponse()
  const [stepError, setStepError] = useState("")
  const [savedNotice, setSavedNotice] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const { draft, recovered } = drafts.get(form.id)
  const { answers, notes, step } = draft
  const category = categoryGroup(form)
  const parsedQuestions = form.questions.map(parseQuestion)
  const splitIndex = Math.max(1, Math.ceil(parsedQuestions.length / 2))
  const questionSteps = [parsedQuestions.slice(0, splitIndex), parsedQuestions.slice(splitIndex)]

  function setAnswer(label: string, value: string) {
    setSavedNotice(false)
    drafts.update(form.id, { answers: { ...answers, [label]: value } })
  }

  function goTo(nextStep: number) {
    setStepError("")
    setSavedNotice(false)
    drafts.update(form.id, { step: nextStep })
  }

  function advanceStep() {
    const invalid = (questionSteps[step] ?? []).some(
      (question) => !isValidAnswer(question, answers[question.label])
    )
    if (invalid) {
      setStepError("Preencha corretamente os campos desta etapa antes de continuar.")
      return
    }
    goTo(Math.min(2, step + 1))
  }

  function saveDraft() {
    if (drafts.save(form.id)) setSavedNotice(true)
    else setStepError("Não foi possível salvar o rascunho neste navegador.")
  }

  function discard() {
    drafts.discard(form.id)
    setStepError("")
    setSavedNotice(false)
    setConfirmDiscard(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = parsedQuestions.find((question) => !isValidAnswer(question, answers[question.label]))
    if (invalid) {
      setStepError(`Revise a resposta de "${invalid.label}".`)
      return
    }
    try {
      await submitResponse.mutateAsync({
        form_id: form.id,
        branch_id: branchId,
        answers,
        notes: notes || null,
      })
    } catch {
      return // o erro já aparece no aviso (toast)
    }
    drafts.discard(form.id)
  }

  const notice = savedNotice
    ? "Rascunho salvo neste dispositivo."
    : recovered
      ? "Rascunho recuperado."
      : ""

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <CategoryIcon form={form} className="size-10" />
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{form.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <Badge variant="outline" className={category.badgeClass}>
                {category.label}
              </Badge>
              <span>{scopeLabel(form)}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onShowModel}>
            <Eye className="size-4" />
            Ver modelo
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            onClick={() => printHtml(buildFormHtml(printableForm(form)))}
            aria-label="Imprimir formulário"
            title="Imprimir formulário em branco"
          >
            <Printer className="size-4" />
          </Button>
          {canManage ? (
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Editar formulário"
              title="Editar formulário"
              onClick={onEdit}
            >
              <Edit3 className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="border-b bg-[color:var(--bg-surface-soft)]/60 px-4 py-4">
        <div className="mx-auto grid max-w-2xl grid-cols-[auto_1fr_auto_1fr_auto] items-start gap-2">
          {STEP_LABELS.map((label, index) => (
            <div key={label} className="contents">
              <div className="flex min-w-20 flex-col items-center text-center">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-xs font-semibold",
                    index <= step
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-[color:var(--border-strong)] bg-[color:var(--bg-surface)] text-[color:var(--text-muted)]"
                  )}
                >
                  {index + 1}
                </span>
                <span
                  className={cn(
                    "mt-1 text-[10px] font-medium",
                    index === step ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  {label}
                </span>
              </div>
              {index < STEP_LABELS.length - 1 ? (
                <div
                  className={cn(
                    "mt-3.5 h-px min-w-6",
                    index < step ? "bg-primary" : "bg-[color:var(--border-strong)]"
                  )}
                />
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="min-h-64 p-4 sm:p-5">
          {form.description && step === 0 ? (
            <p className="mb-4 text-sm leading-5 text-[color:var(--text-muted)]">{form.description}</p>
          ) : null}

          {step < 2 ? (
            <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
              {(questionSteps[step] ?? []).map((question) => {
                const kind = fieldKind(question)
                const answer = answers[question.label] ?? ""
                const isChoice = kind === "choice" || kind === "rating"
                const choices = kind === "rating" ? RATING_VALUES : question.options
                return (
                  <div
                    key={question.label}
                    className={cn("space-y-1 text-sm", (kind === "long_text" || isChoice) && "md:col-span-2")}
                  >
                    <span className="text-xs font-medium">
                      {question.label}
                      {question.required ? null : (
                        <span className="ml-1 font-normal text-muted-foreground">(opcional)</span>
                      )}
                    </span>
                    {isChoice ? (
                      <div role="radiogroup" aria-label={question.label} className="flex flex-wrap gap-1.5">
                        {choices.map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            role="radio"
                            aria-checked={answer === choice}
                            className={cn(
                              "h-8 rounded-lg border px-3 text-sm transition-colors",
                              answer === choice
                                ? "border-primary bg-primary text-primary-foreground"
                                : "bg-[color:var(--bg-surface)] hover:bg-[color:var(--bg-surface-soft)]"
                            )}
                            onClick={() => setAnswer(question.label, answer === choice ? "" : choice)}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    ) : kind === "employee" ? (
                      <Select
                        aria-label={question.label}
                        value={answer}
                        onValueChange={(value) => setAnswer(question.label, value)}
                        placeholder={employees.isLoading ? "Carregando..." : "Selecione o colaborador"}
                        options={(employees.data ?? [])
                          .filter((employee) => employee.active)
                          .map((employee) => ({
                            value: employee.name,
                            label: employee.role ? `${employee.name} - ${employee.role}` : employee.name,
                          }))}
                      />
                    ) : kind === "long_text" ? (
                      <textarea
                        aria-label={question.label}
                        className={textareaClass}
                        value={answer}
                        onChange={(event) => setAnswer(question.label, event.target.value)}
                      />
                    ) : (
                      <Input
                        aria-label={question.label}
                        type={kind === "email" || kind === "date" || kind === "time" ? kind : "text"}
                        inputMode={kind === "cpf" || kind === "phone" ? "numeric" : undefined}
                        maxLength={kind === "cpf" ? 14 : kind === "phone" ? 15 : undefined}
                        placeholder={kind === "cpf" ? "000.000.000-00" : kind === "phone" ? "(00) 00000-0000" : undefined}
                        autoComplete={kind === "email" ? "email" : kind === "phone" ? "tel" : undefined}
                        value={answer}
                        onChange={(event) =>
                          setAnswer(question.label, normalizeAnswer(kind, event.target.value))
                        }
                      />
                    )}
                  </div>
                )
              })}
              {step === 1 ? (
                <label className="space-y-1 text-sm md:col-span-2">
                  <span className="text-xs font-medium">Observação geral</span>
                  <textarea
                    className={textareaClass}
                    value={notes}
                    onChange={(event) => {
                      setSavedNotice(false)
                      drafts.update(form.id, { notes: event.target.value })
                    }}
                  />
                </label>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-[color:var(--text-muted)]">
                Confira as respostas. Para corrigir algo, use <strong>Voltar</strong>; se estiver tudo
                certo, clique em <strong>Enviar respostas</strong>.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {parsedQuestions.map((question) => (
                  <div key={question.label} className="rounded-lg border bg-[color:var(--bg-surface-soft)] px-3 py-2">
                    <div className="text-[11px] font-medium text-muted-foreground">{question.label}</div>
                    <div className="mt-1 break-words text-sm">{answers[question.label] || "Não informado"}</div>
                  </div>
                ))}
              </div>
              {notes ? (
                <div className="rounded-lg border bg-[color:var(--bg-surface-soft)] px-3 py-2">
                  <div className="text-[11px] font-medium text-muted-foreground">Observação geral</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{notes}</p>
                </div>
              ) : null}
            </div>
          )}

          {stepError ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300">
              {stepError}
            </div>
          ) : null}
          {notice ? (
            <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-sky-300">
              {notice}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-[color:var(--bg-surface-soft)]/50 px-4 py-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => (drafts.hasProgress(form.id) ? setConfirmDiscard(true) : discard())}
          >
            Descartar
          </Button>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={saveDraft}>
              <Save className="size-4" />
              Salvar rascunho
            </Button>
            {step > 0 ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => goTo(Math.max(0, step - 1))}>
                <ChevronLeft className="size-4" />
                Voltar
              </Button>
            ) : null}
            {/* key: botões diferentes no mesmo lugar não podem reaproveitar o elemento,
                senão o clique em "Revisar" vira um envio quando o botão troca de tipo. */}
            {step < 2 ? (
              <Button key="next" type="button" size="sm" onClick={advanceStep}>
                {step === 1 ? "Revisar e enviar" : "Próximo"}
                <ChevronRight className="size-4" />
              </Button>
            ) : (
              <Button key="submit" type="submit" size="sm" disabled={submitResponse.isPending}>
                <Send className="size-4" />
                {submitResponse.isPending ? "Enviando..." : "Enviar respostas"}
              </Button>
            )}
          </div>
        </div>
      </form>

      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Descartar respostas</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            As respostas preenchidas em "{form.title}" e o rascunho salvo serão apagados.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
              Continuar preenchendo
            </Button>
            <Button variant="destructive" onClick={discard}>
              Descartar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
