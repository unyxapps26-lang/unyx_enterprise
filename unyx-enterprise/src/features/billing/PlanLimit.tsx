import { ArrowUpCircle } from "lucide-react"
import { Link } from "react-router-dom"

import { useAuth } from "@/app/providers/auth-context"
import { Button } from "@/components/ui/button"
import { isOrgAdminRole, usePlanLimit } from "@/hooks/useBilling"
import { cn } from "@/lib/utils"

type LimitKind = "branches" | "employees"

const kindLabel: Record<LimitKind, string> = { branches: "filiais", employees: "colaboradores ativos" }

/** "18 de 30 colaboradores ativos" no cabeçalho; no limite, botão para aumentar o plano. */
export function PlanLimitBadge({ kind }: { kind: LimitKind }) {
  const { profile } = useAuth()
  const { used, limit, reached } = usePlanLimit(kind)
  if (limit == null) return null
  const near = limit > 0 && used / limit >= 0.8

  return (
    <div className="flex items-center gap-2">
      <span
        title={`Limite do plano: ${limit} ${kindLabel[kind]}`}
        className={cn(
          "rounded-full border px-2 py-0.5 text-xs font-medium",
          reached
            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            : near
              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              : "text-muted-foreground"
        )}
      >
        {used} de {limit} {kindLabel[kind]}
      </span>
      {reached && isOrgAdminRole(profile?.role) ? (
        <Button asChild size="sm">
          <Link to="/app/billing">
            <ArrowUpCircle className="size-4" />
            Aumentar plano
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
