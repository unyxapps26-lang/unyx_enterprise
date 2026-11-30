import { useEffect, useMemo, useRef, useState } from "react"
import type { FormEvent } from "react"
import {
  Building2,
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  FileUp,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react"

import { useAuth } from "@/app/providers/auth-context"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  isOrgAdminRole,
  useBillingProfile,
  useCreatePaymentRequest,
  useEntitlements,
  usePaymentRequests,
  usePaymentSettings,
  usePlanCatalog,
  usePlanModules,
  useSaveBillingProfile,
  useUploadPaymentProof,
} from "@/hooks/useBilling"
import { formatDateBR, formatDateTimeBR } from "@/lib/format"
import { buildPixPayload } from "@/lib/pix"
import { cn } from "@/lib/utils"
import type { Entitlements, PaymentRequest, PlanCatalogItem } from "@/services/billingApi"
import type { SubscriptionPlan } from "@/types/domain"

import {
  centsToBRL,
  limitText,
  moduleLabel,
  moduleLevelLabel,
  paymentStatusLabel,
  paymentStatusVariant,
  phaseTone,
  subscriptionStatusLabel,
} from "./billingLabels"

const alertClass = "rounded-lg border px-3 py-2 text-sm"

function phaseMessage(ent: Entitlements): string | null {
  if (ent.legacy) {
    return `Sua empresa está no plano de transição, com todos os módulos liberados até ${formatDateBR(ent.legacy_until)}.`
  }
  if (ent.pending_payment === "proof_sent") {
    return ent.proof_grace_until
      ? `Comprovante em conferência. O acesso segue liberado até ${formatDateTimeBR(ent.proof_grace_until)}.`
      : "Comprovante em conferência. Avisaremos quando o pagamento for aprovado."
  }
  const due = formatDateBR(ent.due_at)
  if (ent.delete_at && !ent.trial_active) {
    return `O teste grátis terminou em ${due}. Escolha um plano e pague até ${formatDateBR(ent.delete_at)}: depois dessa data a empresa e todos os dados são excluídos. O teste grátis vale uma vez por dono, e-mail e CNPJ/CPF.`
  }
  switch (ent.phase) {
    case "upcoming":
      return ent.status === "trial"
        ? `Faltam ${ent.trial_days_left ?? ent.days_to_due} dia(s) de teste grátis (até ${due}). Escolha um plano para continuar.`
        : `Seu plano vence em ${ent.days_to_due} dia(s) (${due}). Renove para não ter interrupção.`
    case "due":
      return `O plano venceu em ${due}. Pague hoje para evitar o bloqueio.`
    case "final_warning":
      return `Último aviso: o plano venceu em ${due}. Sem pagamento, a empresa fica somente leitura amanhã.`
    case "blocked":
      return "A empresa está somente leitura por falta de pagamento. Os dados continuam disponíveis; pague para voltar a registrar."
    default:
      return null
  }
}

function UsageBar({ used, limit }: { used: number; limit: number | null }) {
  if (limit == null || limit <= 0) return null
  const pct = Math.min(100, Math.round((used / limit) * 100))
  return (
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div
        className={cn("h-full rounded-full", pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-primary")}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

function PixPaymentCard({
  request,
  pixKey,
  pixName,
  pixCity,
  supportPhone,
}: {
  request: PaymentRequest
  pixKey: string | null
  pixName: string | null
  pixCity: string | null
  supportPhone: string | null
}) {
  const uploadProof = useUploadPaymentProof()
  const fileRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  const payload = useMemo(
    () =>
      pixKey
        ? buildPixPayload({
            key: pixKey,
            name: pixName ?? "",
            city: pixCity ?? "",
            amountCents: request.amount_cents,
            txid: request.txid,
          })
        : null,
    [pixKey, pixName, pixCity, request.amount_cents, request.txid]
  )

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copyPayload() {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <QrCode className="size-4" />
            Pagamento em aberto
          </CardTitle>
          <Badge variant={paymentStatusVariant(request.status)}>{paymentStatusLabel[request.status]}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs text-muted-foreground">Valor</div>
            <div className="text-base font-semibold">{centsToBRL(request.amount_cents)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Período</div>
            <div className="font-medium">{request.period_days} dias</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Identificador</div>
            <div className="font-mono text-xs">{request.txid}</div>
          </div>
        </div>

        {request.status === "pending" ? (
          payload ? (
            <div className="space-y-2">
              <div className="text-sm font-medium">PIX copia e cola</div>
              <textarea
                readOnly
                value={payload}
                onFocus={(event) => event.currentTarget.select()}
                className="min-h-20 w-full rounded-lg border bg-slate-50 px-2.5 py-2 font-mono text-xs break-all outline-none dark:bg-slate-800/60"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={() => void copyPayload()}>
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copiado" : "Copiar código PIX"}
                </Button>
                <span className="text-xs text-muted-foreground">
                  Recebedor: {pixName ?? "-"} · Chave: {pixKey}
                </span>
              </div>
            </div>
          ) : (
            <div className={cn(alertClass, phaseTone.upcoming)}>
              A chave PIX da plataforma ainda não foi configurada.
              {supportPhone ? ` Fale com o suporte: ${supportPhone}.` : " Fale com o suporte."}
            </div>
          )
        ) : null}

        <div className="space-y-2 rounded-lg border px-3 py-3">
          <div className="text-sm font-medium">
            {request.status === "proof_sent" ? "Comprovante enviado" : "Depois de pagar, envie o comprovante"}
          </div>
          <p className="text-xs text-muted-foreground">
            {request.status === "proof_sent"
              ? `Enviado em ${formatDateTimeBR(request.proof_sent_at)}. Se precisar, envie outro arquivo.`
              : "Imagem (JPG, PNG, WEBP) ou PDF de até 5 MB. O plano é liberado após a conferência."}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) uploadProof.mutate({ requestId: request.id, file })
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploadProof.isPending}
            onClick={() => fileRef.current?.click()}
          >
            <FileUp className="size-4" />
            {uploadProof.isPending ? "Enviando..." : "Enviar comprovante"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function PlanOption({
  plan,
  current,
  modules,
  disabled,
  pending,
  onPay,
}: {
  plan: PlanCatalogItem
  current: boolean
  modules: Array<{ key: string; level: string }>
  disabled: boolean
  pending: boolean
  onPay: () => void
}) {
  const included = modules.filter((module) => module.level === "basic" || module.level === "full")
  const optional = modules.filter((module) => module.level === "optional")

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4",
        current && "border-primary/60 bg-[color-mix(in_srgb,var(--primary)_6%,var(--bg-surface))]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-base font-semibold">{plan.label}</div>
          <div className="text-xs text-muted-foreground">
            {plan.max_branches == null ? "Filiais ilimitadas" : `Até ${plan.max_branches} filial(is)`} ·{" "}
            {plan.max_employees == null ? "colaboradores ilimitados" : `${plan.max_employees} colaboradores`}
          </div>
        </div>
        {current ? <Badge variant="outline">Plano atual</Badge> : null}
      </div>

      <div>
        <span className="text-2xl font-semibold">{centsToBRL(plan.price_cents)}</span>
        {plan.price_cents != null ? <span className="text-xs text-muted-foreground"> /mês</span> : null}
      </div>

      <ul className="flex-1 space-y-1 text-xs">
        {included.map((module) => (
          <li key={module.key} className="flex items-center gap-1.5">
            <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            {moduleLabel[module.key] ?? module.key}
            {module.level === "basic" ? (
              <span className="text-muted-foreground">({moduleLevelLabel.basic})</span>
            ) : null}
          </li>
        ))}
        {optional.length > 0 ? (
          <li className="pt-1 text-muted-foreground">
            Opcionais: {optional.map((module) => moduleLabel[module.key] ?? module.key).join(", ")}
          </li>
        ) : null}
      </ul>

      <Button type="button" variant={current ? "outline" : "default"} disabled={disabled} onClick={onPay}>
        <CreditCard className="size-4" />
        {pending ? "Gerando..." : current ? "Renovar com PIX" : "Assinar com PIX"}
      </Button>
    </div>
  )
}

function BillingContactCard() {
  const billingProfile = useBillingProfile()
  const saveProfile = useSaveBillingProfile()
  const [form, setForm] = useState({ contact_name: "", phone: "", email: "" })
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  const data = billingProfile.data
  const key = data?.updated_at ?? (billingProfile.isSuccess ? "empty" : null)
  if (key && key !== loadedFor) {
    setLoadedFor(key)
    setForm({
      contact_name: data?.contact_name ?? "",
      phone: data?.phone ?? "",
      email: data?.email ?? "",
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveProfile.mutate(form)
  }

  return (
    <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
      <CardHeader>
        <CardTitle>Contato de cobrança</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <p className="text-xs text-muted-foreground">
            Usado pelo suporte para avisos de vencimento e confirmação de pagamento.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Responsável</span>
              <Input
                value={form.contact_name}
                onChange={(event) => setForm((current) => ({ ...current, contact_name: event.target.value }))}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Telefone / WhatsApp</span>
              <Input
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">E-mail</span>
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              />
            </label>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saveProfile.isPending || billingProfile.isLoading}>
              {saveProfile.isPending ? "Salvando..." : "Salvar contato"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

export function BillingPage() {
  const { profile } = useAuth()
  const isAdmin = isOrgAdminRole(profile?.role)
  const entitlements = useEntitlements()
  const catalog = usePlanCatalog()
  const planModules = usePlanModules()
  const requests = usePaymentRequests()
  const paymentSettings = usePaymentSettings()
  const createRequest = useCreatePaymentRequest()
  const [payingPlan, setPayingPlan] = useState<SubscriptionPlan | null>(null)

  const ent = entitlements.data
  const requestList = useMemo(() => requests.data ?? [], [requests.data])
  const openRequest = requestList.find(
    (request) => request.status === "pending" || request.status === "proof_sent"
  )
  const modulesByPlan = useMemo(() => {
    const map = new Map<string, Array<{ key: string; level: string }>>()
    for (const row of planModules.data ?? []) {
      const list = map.get(row.plan) ?? []
      list.push({ key: row.module_key, level: row.level })
      map.set(row.plan, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => (moduleLabel[a.key] ?? a.key).localeCompare(moduleLabel[b.key] ?? b.key, "pt-BR"))
    }
    return map
  }, [planModules.data])

  function refreshAll() {
    void entitlements.refetch()
    void catalog.refetch()
    void requests.refetch()
  }

  function payPlan(plan: SubscriptionPlan) {
    if (
      openRequest &&
      !window.confirm(
        openRequest.status === "proof_sent"
          ? "Já existe um comprovante em conferência. Gerar um novo pagamento mesmo assim?"
          : "Já existe um pagamento em aberto. Ele será substituído por um novo. Continuar?"
      )
    ) {
      return
    }
    setPayingPlan(plan)
    createRequest.mutate(plan, { onSettled: () => setPayingPlan(null) })
  }

  if (!isAdmin) {
    return (
      <>
        <PageHeader large title="Plano e cobrança" description="Assinatura, pagamentos e limites da empresa." />
        <div className="p-6">
          <StateBlock
            title="Acesso restrito"
            description="Somente o proprietário ou um administrador da empresa vê e paga o plano."
          />
        </div>
      </>
    )
  }

  const message = ent ? phaseMessage(ent) : null
  const tone = ent?.legacy ? phaseTone.legacy : ent?.phase ? phaseTone[ent.phase] : ""
  const currentPlan = catalog.data?.find((plan) => plan.plan === ent?.plan)

  return (
    <>
      <PageHeader
        large
        title="Plano e cobrança"
        description="Assinatura, pagamento por PIX, limites de uso e histórico."
        action={
          <Button variant="outline" size="icon" type="button" onClick={refreshAll} aria-label="Atualizar">
            <RefreshCw className="size-4" />
          </Button>
        }
      />

      <div className="space-y-6 p-6">
        {entitlements.isLoading || catalog.isLoading ? (
          <StateBlock type="loading" title="Carregando plano" />
        ) : entitlements.isError ? (
          <StateBlock type="error" title="Erro ao carregar o plano" description={entitlements.error.message} />
        ) : !ent || !ent.plan ? (
          <StateBlock
            title="Nenhuma assinatura encontrada"
            description="Conclua o primeiro acesso da empresa ou fale com o suporte."
          />
        ) : (
          <>
            {message ? (
              <div className={cn(alertClass, tone || "border-[color:var(--border-soft)]")}>
                <div className="flex items-start gap-2">
                  {ent.read_only ? <Lock className="mt-0.5 size-4 shrink-0" /> : <CalendarClock className="mt-0.5 size-4 shrink-0" />}
                  <span>{message}</span>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {[
                {
                  title: "Plano",
                  value: currentPlan?.label ?? ent.plan,
                  detail: ent.status ? subscriptionStatusLabel[ent.status] : "",
                  icon: <ShieldCheck />,
                },
                {
                  title: ent.status === "trial" ? "Teste até" : "Vencimento",
                  value: formatDateBR(ent.due_at),
                  detail: ent.days_to_due != null ? `${ent.days_to_due} dia(s)` : "Sem vencimento",
                  icon: <CalendarClock />,
                },
                {
                  title: "Filiais",
                  value: limitText(ent.usage.branches, ent.limits.branches),
                  detail: "Filiais cadastradas / limite do plano",
                  icon: <Building2 />,
                  bar: <UsageBar used={ent.usage.branches} limit={ent.limits.branches} />,
                },
                {
                  title: "Colaboradores ativos",
                  value: limitText(ent.usage.employees, ent.limits.employees),
                  detail: "Colaboradores ativos / limite do plano",
                  icon: <Users />,
                  bar: <UsageBar used={ent.usage.employees} limit={ent.limits.employees} />,
                },
              ].map((metric) => (
                <div
                  key={metric.title}
                  title={metric.detail}
                  className="flex items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 shadow-sm dark:bg-[color:var(--bg-surface)]"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800 [&_svg]:size-3.5">
                    {metric.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
                      {metric.title}
                    </div>
                    <div className="truncate text-base font-semibold leading-tight">{metric.value}</div>
                    {"bar" in metric ? metric.bar : null}
                  </div>
                </div>
              ))}
            </div>

            {openRequest ? (
              <PixPaymentCard
                request={openRequest}
                pixKey={paymentSettings.data?.pix_key ?? null}
                pixName={paymentSettings.data?.pix_name ?? null}
                pixCity={paymentSettings.data?.pix_city ?? null}
                supportPhone={paymentSettings.data?.support_phone ?? null}
              />
            ) : null}

            <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
              <CardHeader>
                <CardTitle>Planos</CardTitle>
              </CardHeader>
              <CardContent>
                {catalog.isError ? (
                  <StateBlock type="error" title="Erro ao carregar planos" description={catalog.error.message} />
                ) : (
                  <div className="grid gap-3 md:grid-cols-3">
                    {(catalog.data ?? []).map((plan) => (
                      <PlanOption
                        key={plan.plan}
                        plan={plan}
                        current={plan.plan === ent.plan && ent.status === "active"}
                        modules={modulesByPlan.get(plan.plan) ?? []}
                        disabled={createRequest.isPending || plan.price_cents == null}
                        pending={payingPlan === plan.plan}
                        onPay={() => payPlan(plan.plan)}
                      />
                    ))}
                  </div>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  O pagamento libera {openRequest?.period_days ?? 30} dias. Renovação antes do vencimento soma ao
                  período atual.
                </p>
              </CardContent>
            </Card>

            <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
              <CardHeader>
                <CardTitle>Histórico de pagamentos</CardTitle>
              </CardHeader>
              <CardContent>
                {requests.isLoading ? (
                  <StateBlock type="loading" title="Carregando pagamentos" />
                ) : requests.isError ? (
                  <StateBlock type="error" title="Erro ao carregar pagamentos" description={requests.error.message} />
                ) : requestList.length === 0 ? (
                  <StateBlock title="Nenhum pagamento ainda" description="Os pagamentos gerados aparecem aqui." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Data</th>
                          <th className="px-4 py-3 font-medium">Plano</th>
                          <th className="px-4 py-3 font-medium">Valor</th>
                          <th className="px-4 py-3 font-medium">Situação</th>
                          <th className="px-4 py-3 font-medium">Observação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requestList.map((request) => (
                          <tr key={request.id} className="border-b last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800">
                            <td className="px-4 py-3">{formatDateTimeBR(request.created_at)}</td>
                            <td className="px-4 py-3">
                              {catalog.data?.find((plan) => plan.plan === request.plan)?.label ?? request.plan}
                            </td>
                            <td className="px-4 py-3 font-medium">{centsToBRL(request.amount_cents)}</td>
                            <td className="px-4 py-3">
                              <Badge variant={paymentStatusVariant(request.status)}>
                                {paymentStatusLabel[request.status]}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{request.review_note ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <BillingContactCard />
          </>
        )}
      </div>
    </>
  )
}
