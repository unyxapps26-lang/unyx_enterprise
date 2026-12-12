import { useMemo, useState } from "react"
import { Search, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useOrganization } from "@/hooks/useUnyxData"
import { fitsSegment } from "@/lib/segmentFeatures"
import { cn } from "@/lib/utils"
import type { FormTemplate } from "./formQuestions"
import { formTemplates } from "./formTemplates"
import { categoryFilters, categoryGroup, normalizeText, type CategoryKey } from "./formUtils"

/** Galeria de modelos prontos: busca, filtro por categoria e cards com resumo. */
export function FormTemplatePicker({
  currentQuestionCount,
  onApply,
  onClose,
}: {
  currentQuestionCount: number
  onApply: (template: FormTemplate) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState<CategoryKey | "all">("all")
  const [pending, setPending] = useState<FormTemplate | null>(null)
  const segment = useOrganization().data?.segment ?? null
  // Só os modelos que fazem sentido no segmento da empresa.
  const available = useMemo(() => formTemplates.filter((template) => fitsSegment(segment, template.segments)), [segment])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const template of available) {
      const key = categoryGroup(template).key
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [available])

  const visible = useMemo(() => {
    const query = normalizeText(search.trim())
    return available.filter((template) => {
      if (category !== "all" && categoryGroup(template).key !== category) return false
      if (!query) return true
      return normalizeText(
        [template.name, template.description, template.category, ...template.questions].join(" ")
      ).includes(query)
    })
  }, [available, category, search])

  function choose(template: FormTemplate) {
    if (currentQuestionCount > 0) setPending(template)
    else onApply(template)
  }

  return (
    <div className="space-y-2 rounded-lg border bg-[color:var(--bg-surface-soft)] p-2">
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            value={search}
            placeholder={`Buscar entre ${available.length} modelos...`}
            aria-label="Buscar modelo"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar modelos" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {categoryFilters
          .filter(([key]) => key === "all" || counts.has(key))
          .map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={category === key ? "default" : "outline"}
              className="h-7 shrink-0 rounded-md px-2.5 text-[11px]"
              onClick={() => setCategory(key)}
            >
              {label}
              <span className="text-[10px] opacity-70">
                {key === "all" ? available.length : counts.get(key)}
              </span>
            </Button>
          ))}
      </div>

      {pending ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span className="min-w-0 flex-1">
            Substituir {currentQuestionCount === 1 ? "a pergunta atual" : `as ${currentQuestionCount} perguntas atuais`} pelo modelo "{pending.name}"?
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 bg-transparent text-inherit dark:border-amber-500/40"
            onClick={() => setPending(null)}
          >
            Manter as atuais
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7"
            onClick={() => {
              onApply(pending)
              setPending(null)
            }}
          >
            Substituir
          </Button>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-muted-foreground">
          Nenhum modelo encontrado. Tente outra palavra ou categoria.
        </p>
      ) : (
        <div className="grid max-h-[36vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {visible.map((template) => {
            const group = categoryGroup(template)
            const Icon = group.icon
            return (
              <button
                key={template.key}
                type="button"
                className={cn(
                  "group flex items-start gap-2.5 rounded-lg border bg-[color:var(--bg-surface)] p-2.5 text-left transition-colors hover:border-primary hover:bg-primary/5",
                  pending?.key === template.key && "border-primary ring-1 ring-primary/20"
                )}
                onClick={() => choose(template)}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg text-white",
                    group.iconTone
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight">{template.name}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted-foreground">
                    {template.description}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span className={cn("rounded border px-1 py-px font-medium", group.badgeClass)}>
                      {group.label}
                    </span>
                    <span>{template.questions.length} perguntas</span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
