import { CalendarClock, Lock } from "lucide-react"
import { Link } from "react-router-dom"

import { useAuth } from "@/app/providers/auth-context"
import { Button } from "@/components/ui/button"
import { isOrgAdminRole, useEntitlements, usePlanCatalog, usePlanModules } from "@/hooks/useBilling"
import { cheapestPlanWithModule, moduleForPath } from "@/lib/entitlements"
import { formatDateBR, formatDateTimeBR } from "@/lib/format"
import { cn } from "@/lib/utils"

import { moduleLabel, phaseTone } from "./billingLabels"

/** Página exibida no lugar de uma tela cujo módulo não está no plano. */
export function ModuleLockedPage({ pathname }: { pathname: string }) {
  const { profile } = useAuth()
  const catalog = usePlanCatalog()
  const planModules = usePlanModules()
  const module = moduleForPath(pathname)
  const plan = module ? cheapestPlanWithModule(module, planModules.data ?? [], catalog.data ?? []) : null
  const planName = catalog.data?.find((p) => p.plan === plan)?.label
  const isAdmin = isOrgAdminRole(profile?.role)

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md space-y-4 rounded-2xl border bg-[color:var(--bg-surface)] p-6 text-center shadow-sm">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800">
          <Lock className="size-5" />
        </span>
        <div>
          <h1 className="text-lg font-semibold">{module ? moduleLabel[module] ?? "Módulo" : "Módulo"} não está no seu plano</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {planName ? `Disponível a partir do plano ${planName}.` : "Fale com o suporte para liberar este módulo."}
            {isAdmin ? "" : " Peça ao proprietário ou administrador da empresa para mudar o plano."}
          </p>
        </div>
        {isAdmin ? (
          <Button asChild>
            <Link to="/app/billing">Ver planos</Link>
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** Faixa no topo do app: teste acabando, vencimento, último aviso ou somente leitura. */
export function BillingBanner() {
  const { profile } = useAuth()
  const entitlements = useEntitlements()
  const ent = entitlements.data
  const isAdmin = isOrgAdminRole(profile?.role)
  if (!ent || !ent.enforced || ent.legacy || !ent.phase) return null

  const due = formatDateBR(ent.due_at)
  let message: string | null = null
  if (ent.read_only) {
    message = "Empresa em modo somente leitura por falta de pagamento. Os dados continuam disponíveis."
  } else if (ent.pending_payment === "proof_sent" && ent.proof_grace_until) {
    message = `Comprovante em conferência. Acesso garantido até ${formatDateTimeBR(ent.proof_grace_until)}.`
  } else if (ent.phase === "upcoming") {
    message = ent.status === "trial" ? `Faltam ${ent.trial_days_left ?? ent.days_to_due} dia(s) de teste grátis.` : `O plano vence em ${ent.days_to_due} dia(s) (${due}).`
  } else if (ent.phase === "due") {
    message = `O plano venceu em ${due}. Regularize hoje para evitar o bloqueio.`
  } else if (ent.phase === "final_warning") {
    message = `Último aviso: sem pagamento, a empresa fica somente leitura amanhã.`
  }

  // Teste não convertido: avisa a data de exclusão da empresa.
  if (ent.delete_at && !ent.trial_active && ent.pending_payment !== "proof_sent") {
    message = `${ent.read_only ? "Empresa em modo somente leitura. " : ""}O teste grátis terminou: escolha um plano até ${formatDateBR(ent.delete_at)} ou a empresa e os dados serão excluídos.`
  }

  // Equipe só vê o aviso quando algo já está bloqueado; o dono vê todos.
  if (!message || (!isAdmin && !ent.read_only)) return null
  const tone = ent.read_only ? phaseTone.blocked : phaseTone[ent.phase]

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm", tone)}>
      {ent.read_only ? <Lock className="size-4" /> : <CalendarClock className="size-4" />}
      <span>{message}</span>
      {isAdmin ? (
        <Link to="/app/billing" className="font-semibold underline underline-offset-2">
          {ent.read_only || ent.phase !== "upcoming" ? "Pagar agora" : "Ver planos"}
        </Link>
      ) : null}
    </div>
  )
}
