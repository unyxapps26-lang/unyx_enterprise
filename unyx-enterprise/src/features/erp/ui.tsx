// Peças comuns das telas de Financeiro, Estoque, Compras e Comercial,
// no mesmo padrão de Clientes e Formulários (PADROES_DE_TELA.md).

import { useMemo, useState, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Combobox } from "@/components/ui/select"
import { cn } from "@/lib/utils"

/**
 * Busca com sugestões que devolve o id do item escolhido (produto, cliente...).
 * Rótulos repetidos ganham um sufixo para continuarem únicos.
 */
export function EntityPicker({
  items,
  value,
  onChange,
  placeholder = "Digite para buscar",
  className,
}: {
  items: Array<{ id: string; label: string; hint?: string | null }>
  value: string
  onChange: (id: string) => void
  placeholder?: string
  className?: string
}) {
  const options = useMemo(() => {
    const seen = new Map<string, number>()
    return items.map((item) => {
      const base = item.hint ? `${item.label} · ${item.hint}` : item.label
      const count = (seen.get(base) ?? 0) + 1
      seen.set(base, count)
      return { id: item.id, label: count > 1 ? `${base} (${count})` : base }
    })
  }, [items])

  const selectedLabel = options.find((option) => option.id === value)?.label ?? ""
  const [text, setText] = useState(selectedLabel)
  const [syncedValue, setSyncedValue] = useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    if (value === "" || selectedLabel) setText(selectedLabel)
  } else if (value && !text && selectedLabel) {
    // A lista carregou depois do valor (ex.: edição): mostra o rótulo.
    setText(selectedLabel)
  }

  return (
    <Combobox
      className={className}
      placeholder={placeholder}
      value={text}
      suggestions={options.map((option) => option.label)}
      onValueChange={(next) => {
        setText(next)
        const match = options.find((option) => option.label === next)
        const nextId = match?.id ?? ""
        setSyncedValue(nextId)
        if (nextId !== value) onChange(nextId)
      }}
    />
  )
}

export const textareaClass =
  "min-h-20 w-full rounded-lg border bg-white dark:bg-[color:var(--bg-surface)] px-2.5 py-2 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/50"

const toneClass = {
  danger: "border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10",
  warning: "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10",
  success: "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10",
} as const

export interface Metric {
  title: string
  value: ReactNode
  detail: string
  icon: ReactNode
  tone?: keyof typeof toneClass | ""
}

/** Cartões de estatística compactos (padrão 3). */
export function MetricGrid({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {metrics.map((metric) => (
        <div
          key={metric.title}
          title={metric.detail}
          className={cn(
            "flex items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 shadow-sm dark:bg-[color:var(--bg-surface)]",
            metric.tone ? toneClass[metric.tone] : ""
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800 [&_svg]:size-3.5">
            {metric.icon}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[10px] font-medium leading-tight text-muted-foreground">{metric.title}</div>
            <div className="truncate text-base font-semibold leading-tight">{metric.value}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Abas de visão centralizadas (padrão 4). */
export function ViewTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ key: T; label: string; icon?: LucideIcon; badge?: number }>
  value: T
  onChange: (key: T) => void
}) {
  return (
    <div className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border bg-[color:var(--bg-surface)] p-1 shadow-sm">
      {tabs.map(({ key, label, icon: Icon, badge }) => (
        <Button
          key={key}
          type="button"
          size="sm"
          variant={value === key ? "default" : "ghost"}
          aria-pressed={value === key}
          className="h-8 shrink-0 rounded-md px-3 text-xs"
          onClick={() => onChange(key)}
        >
          {Icon ? <Icon className="size-3.5" /> : null}
          {label}
          {badge ? (
            <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">{badge}</span>
          ) : null}
        </Button>
      ))}
    </div>
  )
}

export function Field({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn("block space-y-1 text-sm", className)}>
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {message}
    </div>
  )
}

export function Notice({ children, tone = "warning" }: { children: ReactNode; tone?: keyof typeof toneClass }) {
  return (
    <div className={cn("rounded-lg border px-3 py-2 text-sm text-[color:var(--text-primary)]", toneClass[tone])}>
      {children}
    </div>
  )
}

/** Card com título, filtros à direita e conteúdo (padrão de Clientes). */
export function SectionCard({
  title,
  actions,
  footer,
  children,
}: {
  title: string
  actions?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle>{title}</CardTitle>
          {actions ? <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{actions}</div> : null}
        </div>
        {footer ? <div className="pt-2 text-xs text-muted-foreground">{footer}</div> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export function DataTable({ head, children }: { head: Array<string | { label: string; className?: string }>; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            {head.map((column, index) => {
              const label = typeof column === "string" ? column : column.label
              const className = typeof column === "string" ? "" : column.className
              return (
                <th key={`${label}-${index}`} className={cn("px-4 py-3 font-medium", className)}>
                  {label}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export const rowClass = "border-b last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800"
export const cellClass = "px-4 py-3"
