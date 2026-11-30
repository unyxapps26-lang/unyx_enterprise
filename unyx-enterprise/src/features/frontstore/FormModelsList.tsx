import { ChevronDown, Edit3, FileText, Printer, Trash2 } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { OperationalForm } from "@/types/domain"
import { buildFormHtml, printHtml } from "./formPrint"
import { parseQuestion } from "./formQuestions"
import { categoryGroup, printableForm, scopeLabel } from "./formUtils"

export function FormModelsList({
  forms,
  responsesByFormId,
  expandedIds,
  onToggle,
  canManage,
  onEdit,
  onDeactivate,
}: {
  forms: OperationalForm[]
  responsesByFormId: Map<string, number>
  expandedIds: Set<string>
  onToggle: (formId: string) => void
  canManage: (form: OperationalForm) => boolean
  onEdit: (form: OperationalForm) => void
  onDeactivate: (form: OperationalForm) => void
}) {
  if (forms.length === 0) {
    return (
      <StateBlock
        title="Nenhum modelo cadastrado"
        description="Crie um formulário para disponibilizá-lo ao time."
      />
    )
  }

  const sorted = forms.slice().sort((left, right) => left.title.localeCompare(right.title, "pt-BR"))

  return (
    <div className="space-y-2">
      {sorted.map((item) => {
        const isExpanded = expandedIds.has(item.id)
        const category = categoryGroup(item)
        const manageable = canManage(item)
        return (
          <div key={item.id} className="overflow-hidden rounded-lg border bg-[color:var(--bg-surface)] shadow-sm">
            <div className="flex items-center gap-2 px-3 py-2.5">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-expanded={isExpanded}
                onClick={() => onToggle(item.id)}
              >
                <ChevronDown
                  className={cn("size-4 shrink-0 transition-transform", !isExpanded && "-rotate-90")}
                />
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.title}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                  {scopeLabel(item)}
                </span>
                <Badge variant="outline" className={cn("hidden shrink-0 sm:inline-flex", category.badgeClass)}>
                  {category.label}
                </Badge>
                <Badge variant="outline" className="shrink-0">
                  {responsesByFormId.get(item.id) ?? 0} respostas
                </Badge>
              </button>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => printHtml(buildFormHtml(printableForm(item)))}
                aria-label="Imprimir formulário"
                title="Imprimir formulário em branco"
              >
                <Printer className="size-4" />
              </Button>
              {manageable ? (
                <>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="outline"
                    onClick={() => onEdit(item)}
                    aria-label="Editar formulário"
                    title="Editar formulário"
                  >
                    <Edit3 className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="destructive"
                    onClick={() => onDeactivate(item)}
                    aria-label="Desativar formulário"
                    title="Desativar formulário"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </>
              ) : null}
            </div>
            {isExpanded ? (
              <div className="border-t bg-[color:var(--bg-surface-soft)]/60 px-4 py-3">
                {item.description ? (
                  <p className="mb-3 text-sm leading-5 text-[color:var(--text-muted)]">{item.description}</p>
                ) : null}
                <div className="grid gap-2 md:grid-cols-2">
                  {item.questions.map(parseQuestion).map((question, index) => (
                    <div key={question.raw} className="flex items-start gap-2 text-sm">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--bg-surface)] text-[10px] font-semibold text-[color:var(--text-muted)] ring-1 ring-[color:var(--border-soft)]">
                        {index + 1}
                      </span>
                      <span className="min-w-0 break-words">
                        {question.label}
                        {question.kind === "choice" ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            ({question.options.join(" / ")})
                          </span>
                        ) : question.kind === "rating" ? (
                          <span className="ml-1 text-xs text-muted-foreground">(nota 1-5)</span>
                        ) : null}
                        {question.required ? null : (
                          <span className="ml-1 text-xs text-muted-foreground">(opcional)</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
