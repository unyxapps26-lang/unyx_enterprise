import { useMemo, useState } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, Printer } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { localDateKey } from "@/features/operational/utils"
import { formatDateTimeBR } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { OperationalForm, OperationalFormResponse } from "@/types/domain"
import {
  buildResponseHtml,
  buildResponsesHtml,
  printHtml,
  type PrintableResponse,
} from "./formPrint"
import { summarizeByCollaborator } from "./formSummary"

const RESPONSES_PER_PAGE = 20

function formTitle(response: OperationalFormResponse) {
  return response.operational_forms?.title ?? "Formulário"
}

export function FormResponsesList({
  responses,
  forms,
}: {
  responses: OperationalFormResponse[]
  forms: OperationalForm[]
}) {
  const [formFilter, setFormFilter] = useState("")
  const [authorFilter, setAuthorFilter] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)

  // Perguntas de cada formulário, inclusive dos desativados (vêm junto com a resposta).
  const questionsByFormId = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const response of responses) {
      if (response.operational_forms?.questions) {
        map.set(response.form_id, response.operational_forms.questions)
      }
    }
    for (const form of forms) map.set(form.id, form.questions)
    return map
  }, [forms, responses])

  const formOptions = useMemo(() => {
    const titles = new Map<string, string>()
    for (const response of responses) {
      if (titles.has(response.form_id)) continue
      const inactive = response.operational_forms?.active === false
      titles.set(response.form_id, `${formTitle(response)}${inactive ? " (desativado)" : ""}`)
    }
    return [
      { value: "", label: "Todos os formulários" },
      ...[...titles.entries()]
        .sort((left, right) => left[1].localeCompare(right[1], "pt-BR"))
        .map(([value, label]) => ({ value, label })),
    ]
  }, [responses])

  const authorOptions = useMemo(() => {
    const names = new Set(responses.map((response) => response.user_profiles?.name ?? "Usuário"))
    return [
      { value: "", label: "Qualquer pessoa" },
      ...[...names].sort((left, right) => left.localeCompare(right, "pt-BR")).map((name) => ({
        value: name,
        label: name,
      })),
    ]
  }, [responses])

  const filtered = useMemo(
    () =>
      responses.filter((response) => {
        if (formFilter && response.form_id !== formFilter) return false
        if (authorFilter && (response.user_profiles?.name ?? "Usuário") !== authorFilter) return false
        const day = localDateKey(new Date(response.submitted_at))
        if (dateFrom && day < dateFrom) return false
        if (dateTo && day > dateTo) return false
        return true
      }),
    [authorFilter, dateFrom, dateTo, formFilter, responses]
  )

  const summary = useMemo(
    () => summarizeByCollaborator(filtered, questionsByFormId),
    [filtered, questionsByFormId]
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / RESPONSES_PER_PAGE))
  const visiblePage = Math.min(page, totalPages)
  const pageRows = filtered.slice((visiblePage - 1) * RESPONSES_PER_PAGE, visiblePage * RESPONSES_PER_PAGE)
  const hasFilter = Boolean(formFilter || authorFilter || dateFrom || dateTo)

  function printable(response: OperationalFormResponse): PrintableResponse {
    return {
      formTitle: formTitle(response),
      scope: response.branches?.name ?? "Empresa",
      author: response.user_profiles?.name ?? "Usuário",
      submittedAt: formatDateTimeBR(response.submitted_at),
      answers: response.answers,
      notes: response.notes,
      questions: questionsByFormId.get(response.form_id) ?? null,
    }
  }

  function withPageReset<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value)
      setPage(1)
    }
  }

  if (responses.length === 0) return <StateBlock title="Sem respostas registradas" />

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2 rounded-lg border bg-[color:var(--bg-surface)] p-2 shadow-sm">
        <Select
          aria-label="Filtrar por formulário"
          className="w-full sm:w-56"
          value={formFilter}
          onValueChange={withPageReset(setFormFilter)}
          options={formOptions}
        />
        <Select
          aria-label="Filtrar por quem respondeu"
          className="w-full sm:w-48"
          value={authorFilter}
          onValueChange={withPageReset(setAuthorFilter)}
          options={authorOptions}
        />
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <span>De</span>
          <Input
            type="date"
            aria-label="Data inicial"
            className="w-36"
            value={dateFrom}
            onChange={(event) => withPageReset(setDateFrom)(event.target.value)}
          />
          <span>até</span>
          <Input
            type="date"
            aria-label="Data final"
            className="w-36"
            value={dateTo}
            onChange={(event) => withPageReset(setDateTo)(event.target.value)}
          />
        </div>
        {hasFilter ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setFormFilter("")
              setAuthorFilter("")
              setDateFrom("")
              setDateTo("")
              setPage(1)
            }}
          >
            Limpar filtros
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={filtered.length === 0}
          title={filtered.length === 0 ? "Nenhuma resposta com estes filtros" : undefined}
          onClick={() =>
            printHtml(buildResponsesHtml("Respostas dos formulários", filtered.map(printable), summary))
          }
        >
          <Printer className="size-3.5" />
          Imprimir {filtered.length} {filtered.length === 1 ? "resposta" : "respostas"}
        </Button>
      </div>

      {summary.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border bg-[color:var(--bg-surface)] shadow-sm">
          <div className="border-b px-3 py-2 text-sm font-semibold">Resumo por colaborador</div>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-1.5 font-medium">Colaborador</th>
                <th className="px-3 py-1.5 font-medium">Avaliações</th>
                <th className="px-3 py-1.5 font-medium">No horário</th>
                <th className="px-3 py-1.5 font-medium">Atrasos</th>
                <th className="px-3 py-1.5 font-medium">Faltas</th>
                <th className="px-3 py-1.5 font-medium">Conformidade</th>
                <th className="px-3 py-1.5 font-medium">Nota média</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((row) => {
                const checks = row.conforming + row.nonConforming
                return (
                  <tr key={row.name} className="border-t">
                    <td className="px-3 py-1.5 font-medium">{row.name}</td>
                    <td className="px-3 py-1.5">{row.evaluations}</td>
                    <td className="px-3 py-1.5">{row.onTime}</td>
                    <td className={cn("px-3 py-1.5", row.late > 0 && "text-amber-600 dark:text-amber-400")}>
                      {row.late}
                    </td>
                    <td className={cn("px-3 py-1.5", row.absent > 0 && "text-destructive")}>{row.absent}</td>
                    <td className="px-3 py-1.5">
                      {checks
                        ? `${Math.round((row.conforming / checks) * 100)}% (${row.nonConforming} não conf.)`
                        : "-"}
                    </td>
                    <td className="px-3 py-1.5">
                      {row.ratingCount ? (row.ratingSum / row.ratingCount).toFixed(1) : "-"}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <StateBlock title="Nenhuma resposta" description="Revise os filtros selecionados." />
      ) : (
        pageRows.map((response) => (
          <details key={response.id} className="group overflow-hidden rounded-lg border bg-[color:var(--bg-surface)] shadow-sm">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-3">
              <ChevronDown className="size-4 shrink-0 -rotate-90 transition-transform group-open:rotate-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">{formTitle(response)}</span>
                  {response.operational_forms?.active === false ? (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      Desativado
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {response.branches?.name ?? "Empresa"} - {response.user_profiles?.name ?? "Usuário"}
                  <span className="sm:hidden"> · {formatDateTimeBR(response.submitted_at)}</span>
                </div>
              </div>
              <div className="hidden text-right text-xs text-muted-foreground sm:block">
                {formatDateTimeBR(response.submitted_at)}
              </div>
              <Badge variant="outline" className="shrink-0">
                {Object.values(response.answers).filter((value) => String(value).trim()).length} respostas
              </Badge>
            </summary>
            <div className="border-t bg-[color:var(--bg-surface-soft)]/60 px-4 py-3">
              <div className="grid gap-3 md:grid-cols-2">
                {Object.entries(response.answers).map(([question, answer]) => (
                  <div key={question}>
                    <div className="text-xs font-medium text-muted-foreground">{question}</div>
                    <div className="mt-0.5 whitespace-pre-wrap break-words text-sm">
                      {String(answer) || "Não informado"}
                    </div>
                  </div>
                ))}
              </div>
              {response.notes ? (
                <div className="mt-3 border-t pt-3">
                  <div className="text-xs font-medium text-muted-foreground">Observação geral</div>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm">{response.notes}</p>
                </div>
              ) : null}
              <div className="mt-3 flex justify-end border-t pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => printHtml(buildResponseHtml(printable(response)))}
                >
                  <Printer className="size-3.5" />
                  Imprimir resposta
                </Button>
              </div>
            </div>
          </details>
        ))
      )}

      {filtered.length > RESPONSES_PER_PAGE ? (
        <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <span>
            {(visiblePage - 1) * RESPONSES_PER_PAGE + 1}-
            {Math.min(visiblePage * RESPONSES_PER_PAGE, filtered.length)} de {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-7"
              disabled={visiblePage <= 1}
              aria-label="Página anterior"
              onClick={() => setPage(visiblePage - 1)}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-12 text-center font-medium text-foreground">
              {visiblePage} / {totalPages}
            </span>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-7"
              disabled={visiblePage >= totalPages}
              aria-label="Próxima página"
              onClick={() => setPage(visiblePage + 1)}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
