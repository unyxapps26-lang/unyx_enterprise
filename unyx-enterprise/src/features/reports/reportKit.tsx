// Peças comuns das abas de Relatórios: tabela com CSV, estados de carregamento e contas.
import { useState, type ReactNode } from "react"
import { Download } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { SectionCard, cellClass, rowClass } from "@/features/erp/ui"
import { buildCsv, downloadCsv } from "@/lib/exportCsv"
import { cn } from "@/lib/utils"

export type CsvValue = string | number | boolean | null | undefined

export interface ReportColumn<Row> {
  key: string
  label: string
  /** Valor exportado no CSV (e mostrado, se não houver `render`). */
  value: (row: Row) => CsvValue
  render?: (row: Row) => ReactNode
  align?: "right"
}

/** Tabela de relatório: mostra as primeiras linhas e exporta todas em CSV. */
export function ReportTable<Row>({
  title,
  columns,
  rows,
  filename,
  rowKey,
  empty = "Nada no período",
  footer,
  pageSize = 15,
  rowClassName,
  toolbar,
}: {
  title: string
  columns: ReportColumn<Row>[]
  rows: Row[]
  filename: string
  rowKey: (row: Row, index: number) => string
  empty?: string
  footer?: ReactNode
  pageSize?: number
  rowClassName?: (row: Row) => string | undefined
  /** Controles extras no cabeçalho (ex.: um filtro só desta tabela). */
  toolbar?: ReactNode
}) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? rows : rows.slice(0, pageSize)

  function exportCsv() {
    const csvRows = rows.map((row) =>
      Object.fromEntries(columns.map((column) => [column.key, column.value(row)]))
    )
    downloadCsv(
      buildCsv(csvRows, columns.map((column) => ({ key: column.key, label: column.label }))),
      `${filename}.csv`
    )
  }

  return (
    <SectionCard
      title={title}
      footer={footer}
      actions={
        toolbar || rows.length > 0 ? (
          <>
            {toolbar}
            {rows.length > 0 ? (
              <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
                <Download className="size-3.5" />
                CSV
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      className={cn("whitespace-nowrap px-3 py-2 font-medium", column.align === "right" && "text-right")}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row, index) => (
                  <tr key={rowKey(row, index)} className={cn(rowClass, rowClassName?.(row))}>
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(cellClass, "px-3 py-2", column.align === "right" && "whitespace-nowrap text-right tabular-nums")}
                      >
                        {column.render ? column.render(row) : (column.value(row) ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > pageSize ? (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Mostrando {visible.length} de {rows.length}. O CSV traz todas.
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Mostrar menos" : "Mostrar todas"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SectionCard>
  )
}

/** Estado de uma ou mais buscas: carregando, erro ou o conteúdo. */
export function ReportState({
  queries,
  children,
}: {
  queries: Array<{ isLoading: boolean; isError: boolean; error: Error | null }>
  children: () => ReactNode
}) {
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return <StateBlock type="error" title="Não foi possível carregar o relatório" description={failed.error?.message} />
  }
  if (queries.some((query) => query.isLoading)) {
    return <StateBlock type="loading" title="Carregando relatório" />
  }
  return <>{children()}</>
}

export function Pill({ tone, children }: { tone: "danger" | "warning" | "success" | "neutral"; children: ReactNode }) {
  const classes = {
    danger: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300",
    warning: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
    success: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
    neutral: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  }
  return <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", classes[tone])}>{children}</span>
}
