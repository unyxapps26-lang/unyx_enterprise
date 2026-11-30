import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** Grade dos cards de estatística: 2 colunas no celular, 4 a partir de lg (padrão 3). */
export function BentoGrid({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={cn("grid grid-cols-2 gap-2 lg:grid-cols-4", className)}>{children}</div>
}
