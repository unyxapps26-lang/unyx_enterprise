import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * Card de estatística compacto (PADROES_DE_TELA.md, item 3): sem altura mínima,
 * ícone size-7, número text-base e a descrição no tooltip (title).
 */
export function MetricCard({
  title,
  value,
  detail,
  icon,
  className,
}: {
  title: string
  value: string | number
  detail?: string
  icon?: ReactNode
  className?: string
}) {
  return (
    <div
      title={detail}
      className={cn(
        "flex items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 shadow-sm dark:bg-[color:var(--bg-surface)]",
        className
      )}
    >
      {icon ? (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800 [&_svg]:size-3.5!">
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <div className="truncate text-[10px] font-medium leading-tight text-muted-foreground">{title}</div>
        <div className="truncate text-base font-semibold leading-tight text-[color:var(--text-primary)]">{value}</div>
      </div>
    </div>
  )
}
