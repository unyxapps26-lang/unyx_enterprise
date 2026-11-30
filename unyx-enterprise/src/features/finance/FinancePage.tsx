import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Ban,
  CheckCircle2,
  HandCoins,
  Landmark,
  Link2,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  Unlink,
  Wallet,
} from "lucide-react"

import { useAuth } from "@/app/providers/auth-context"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import {
  useBankAccounts,
  useCancelPayable,
  useCancelReceivable,
  useCreateBankAccount,
  useCreateFinanceEntry,
  useCreatePayables,
  useCreateReceivables,
  useCreateStatementLines,
  useCustomerCredit,
  useDeleteFinanceEntry,
  useDeleteStatementLine,
  useFinanceEntries,
  usePayables,
  usePayPayable,
  useReceivables,
  useReceivePayment,
  useReconcileLine,
  useStatementLines,
  useSuppliers,
  useUnreconcileLine,
} from "@/hooks/useErp"
import { useCustomers } from "@/hooks/useUnyxData"
import { formatDateBR } from "@/lib/format"
import { canAccessUser } from "@/lib/permissions"
import { cn } from "@/lib/utils"
import type {
  BankStatementLine,
  OpenStatus,
  Payable,
  PaymentMethodKey,
  Receivable,
} from "@/services/erpApi"

import {
  cellClass,
  DataTable,
  EntityPicker,
  Field,
  FormError,
  MetricGrid,
  Notice,
  rowClass,
  SectionCard,
  ViewTabs,
} from "../erp/ui"
import {
  addDaysKey,
  daysUntil,
  formatBRL,
  parseDecimal,
  useRefresh,
  todayKey,
} from "../erp/helpers"
import { parseStatementText } from "./statement"

type Tab = "receivables" | "payables" | "entries" | "bank"

const statusLabel: Record<OpenStatus, string> = { open: "Em aberto", paid: "Pago", cancelled: "Cancelado" }

const methodLabel: Record<PaymentMethodKey, string> = {
  cash: "Dinheiro",
  pix: "PIX",
  debit_card: "Cartão de débito",
  credit_card: "Cartão de crédito",
  transfer: "Transferência",
  other: "Outro",
}

const statusFilterOptions = [
  { value: "open", label: "Em aberto" },
  { value: "overdue", label: "Vencidas" },
  { value: "paid", label: "Pagas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "all", label: "Todas" },
]

function dueBadge(status: OpenStatus, dueDate: string) {
  if (status !== "open") {
    return <Badge variant={status === "paid" ? "outline" : "secondary"}>{statusLabel[status]}</Badge>
  }
  const days = daysUntil(dueDate) ?? 0
  if (days < 0) return <Badge variant="destructive">Vencida há {-days} dia(s)</Badge>
  if (days === 0) return <Badge>Vence hoje</Badge>
  return <Badge variant="secondary">Em {days} dia(s)</Badge>
}

function matchStatus(status: OpenStatus, dueDate: string, filter: string) {
  if (filter === "all") return true
  if (filter === "overdue") return status === "open" && (daysUntil(dueDate) ?? 0) < 0
  return status === filter
}

function monthKey(date: string) {
  return date.slice(0, 7)
}

// ================================================================ a receber

function ReceivablesTab() {
  const receivables = useReceivables()
  const customers = useCustomers(null)
  const receive = useReceivePayment()
  const cancel = useCancelReceivable()
  const create = useCreateReceivables()

  const [filter, setFilter] = useState("open")
  const [search, setSearch] = useState("")
  const [paying, setPaying] = useState<Receivable | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState<PaymentMethodKey>("pix")
  const [payError, setPayError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ customerId: "", amount: "", installments: "1", firstDue: "", interval: "30", description: "" })
  const [formError, setFormError] = useState<string | null>(null)
  const credit = useCustomerCredit(form.customerId || null)

  const list = useMemo(() => receivables.data ?? [], [receivables.data])
  const thisMonth = todayKey().slice(0, 7)
  const openList = list.filter((r) => r.status === "open")
  const openTotal = openList.reduce((sum, r) => sum + r.amount - r.paid_amount, 0)
  const overdueTotal = openList
    .filter((r) => (daysUntil(r.due_date) ?? 0) < 0)
    .reduce((sum, r) => sum + r.amount - r.paid_amount, 0)
  const next7 = openList
    .filter((r) => {
      const d = daysUntil(r.due_date) ?? 0
      return d >= 0 && d <= 7
    })
    .reduce((sum, r) => sum + r.amount - r.paid_amount, 0)
  const receivedMonth = list
    .filter((r) => r.paid_at && monthKey(r.paid_at) === thisMonth)
    .reduce((sum, r) => sum + r.paid_amount, 0)

  const filtered = list.filter((r) => {
    const q = search.trim().toLowerCase()
    const text = [r.customers?.name, r.customers?.customer_code, r.description].filter(Boolean).join(" ").toLowerCase()
    return matchStatus(r.status, r.due_date, filter) && (!q || text.includes(q))
  })

  function openPay(row: Receivable) {
    setPaying(row)
    setPayAmount((row.amount - row.paid_amount).toFixed(2).replace(".", ","))
    setPayMethod("pix")
    setPayError(null)
  }

  async function submitPay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paying) return
    const amount = parseDecimal(payAmount)
    if (!(amount > 0)) return setPayError("Informe o valor recebido.")
    try {
      await receive.mutateAsync({ id: paying.id, amount, method: payMethod })
      setPaying(null)
    } catch (error) {
      setPayError(error instanceof Error ? error.message : "Não foi possível registrar.")
    }
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const amount = parseDecimal(form.amount)
    if (!form.customerId) return setFormError("Escolha o cliente.")
    if (!(amount > 0)) return setFormError("Informe o valor.")
    try {
      await create.mutateAsync({
        customerId: form.customerId,
        amount,
        installments: Math.max(1, Number(form.installments) || 1),
        firstDue: form.firstDue || null,
        intervalDays: Math.max(1, Number(form.interval) || 30),
        description: form.description.trim() || null,
      })
      setCreateOpen(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível lançar.")
    }
  }

  return (
    <div className="space-y-6">
      <MetricGrid
        metrics={[
          { title: "Em aberto", value: formatBRL(openTotal), detail: `${openList.length} parcela(s) em aberto`, icon: <Wallet /> },
          { title: "Vencido", value: formatBRL(overdueTotal), detail: "Parcelas vencidas e não pagas", icon: <AlertTriangle />, tone: overdueTotal > 0 ? "danger" : "" },
          { title: "Próximos 7 dias", value: formatBRL(next7), detail: "A vencer nos próximos 7 dias", icon: <ReceiptText />, tone: next7 > 0 ? "warning" : "" },
          { title: "Recebido no mês", value: formatBRL(receivedMonth), detail: "Parcelas quitadas neste mês", icon: <HandCoins />, tone: "success" },
        ]}
      />

      <SectionCard
        title="Contas a receber"
        footer={`Exibindo ${filtered.length} de ${list.length} parcela(s). Vendas a prazo do PDV entram aqui automaticamente.`}
        actions={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="w-full pl-9 sm:w-60" placeholder="Cliente ou descrição" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select aria-label="Situação" className="w-40" value={filter} onValueChange={setFilter} options={statusFilterOptions} />
            <Button
              type="button"
              onClick={() => {
                setForm({ customerId: "", amount: "", installments: "1", firstDue: "", interval: "30", description: "" })
                setFormError(null)
                setCreateOpen(true)
              }}
            >
              <Plus className="size-4" />
              Nova conta
            </Button>
          </>
        }
      >
        {receivables.isLoading ? (
          <StateBlock type="loading" title="Carregando contas a receber" />
        ) : receivables.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={receivables.error.message} />
        ) : filtered.length === 0 ? (
          <StateBlock title="Nenhuma conta encontrada" description={list.length ? "Ajuste os filtros." : "Lance vendas a prazo ou contas avulsas para começar."} />
        ) : (
          <DataTable head={["Vencimento", "Cliente", "Parcela", "Valor", "Situação", ""]}>
            {filtered.map((r) => (
              <tr key={r.id} className={rowClass}>
                <td className={cellClass}>{formatDateBR(r.due_date)}</td>
                <td className={cellClass}>
                  <div className="font-medium">{r.customers?.name ?? "-"}</div>
                  <div className="text-xs text-muted-foreground">{r.description ?? (r.sale_id ? "Venda no PDV" : "")}</div>
                </td>
                <td className={cellClass}>{r.installment_no}/{r.installments_total}</td>
                <td className={cellClass}>
                  <div className="font-medium">{formatBRL(r.amount)}</div>
                  {r.paid_amount > 0 && r.status === "open" ? (
                    <div className="text-xs text-muted-foreground">Recebido {formatBRL(r.paid_amount)}</div>
                  ) : null}
                </td>
                <td className={cellClass}>{dueBadge(r.status, r.due_date)}</td>
                <td className={cellClass}>
                  {r.status === "open" ? (
                    <div className="flex justify-end gap-1">
                      <Button type="button" size="sm" onClick={() => openPay(r)}>
                        <CheckCircle2 className="size-3.5" />
                        Receber
                      </Button>
                      {r.paid_amount === 0 ? (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          aria-label="Cancelar conta"
                          disabled={cancel.isPending}
                          onClick={() => {
                            if (window.confirm(`Cancelar a parcela de ${formatBRL(r.amount)} de ${r.customers?.name ?? "cliente"}?`)) cancel.mutate(r.id)
                          }}
                        >
                          <Ban className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </SectionCard>

      <Dialog open={Boolean(paying)} onOpenChange={(open) => !open && setPaying(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar recebimento</DialogTitle>
          </DialogHeader>
          {paying ? (
            <form className="space-y-4" onSubmit={(e) => void submitPay(e)}>
              <div className="rounded-lg border bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
                {paying.customers?.name} · parcela {paying.installment_no}/{paying.installments_total} · saldo{" "}
                <strong>{formatBRL(paying.amount - paying.paid_amount)}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Valor recebido (R$)">
                  <Input inputMode="decimal" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
                </Field>
                <Field label="Forma">
                  <Select
                    value={payMethod}
                    onValueChange={(v) => setPayMethod(v as PaymentMethodKey)}
                    options={Object.entries(methodLabel).map(([value, label]) => ({ value, label }))}
                  />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">Valor menor que o saldo fica como pagamento parcial.</p>
              <FormError message={payError} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPaying(null)}>Cancelar</Button>
                <Button type="submit" disabled={receive.isPending}>Confirmar recebimento</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nova conta a receber</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => void submitCreate(e)}>
            <Field label="Cliente *">
              <EntityPicker
                items={(customers.data ?? []).map((c) => ({ id: c.id, label: c.name, hint: c.customer_code }))}
                value={form.customerId}
                onChange={(id) => setForm((f) => ({ ...f, customerId: id }))}
                placeholder="Busque pelo nome"
              />
            </Field>
            {credit.data ? (
              <Notice tone={credit.data.overdue_amount > 0 || credit.data.credit_limit <= 0 ? "danger" : "success"}>
                Limite {formatBRL(credit.data.credit_limit)} · em aberto {formatBRL(credit.data.open_amount)} · vencido{" "}
                {formatBRL(credit.data.overdue_amount)}
                {credit.data.credit_limit <= 0 ? " — defina o limite de crédito no cadastro do cliente." : ""}
              </Notice>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Valor total (R$) *">
                <Input inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
              </Field>
              <Field label="Parcelas">
                <Input type="number" min={1} max={60} value={form.installments} onChange={(e) => setForm((f) => ({ ...f, installments: e.target.value }))} />
              </Field>
              <Field label="Intervalo (dias)">
                <Input type="number" min={1} value={form.interval} onChange={(e) => setForm((f) => ({ ...f, interval: e.target.value }))} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="1º vencimento">
                <Input type="date" value={form.firstDue} onChange={(e) => setForm((f) => ({ ...f, firstDue: e.target.value }))} />
              </Field>
              <Field label="Descrição">
                <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              Sem 1º vencimento, vale o prazo de pagamento do cliente. O banco recusa se o cliente estiver inadimplente ou sem limite.
            </p>
            <FormError message={formError} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={create.isPending}>Lançar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ================================================================ a pagar

function PayablesTab() {
  const payables = usePayables()
  const suppliers = useSuppliers()
  const pay = usePayPayable()
  const cancel = useCancelPayable()
  const create = useCreatePayables()

  const [filter, setFilter] = useState("open")
  const [search, setSearch] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ supplierId: "", description: "", category: "", amount: "", installments: "1", firstDue: addDaysKey(30), interval: "30" })
  const [formError, setFormError] = useState<string | null>(null)

  const list = useMemo(() => payables.data ?? [], [payables.data])
  const thisMonth = todayKey().slice(0, 7)
  const openList = list.filter((p) => p.status === "open")
  const openTotal = openList.reduce((sum, p) => sum + p.amount, 0)
  const overdue = openList.filter((p) => (daysUntil(p.due_date) ?? 0) < 0).reduce((sum, p) => sum + p.amount, 0)
  const next7 = openList
    .filter((p) => {
      const d = daysUntil(p.due_date) ?? 0
      return d >= 0 && d <= 7
    })
    .reduce((sum, p) => sum + p.amount, 0)
  const paidMonth = list.filter((p) => p.paid_at && monthKey(p.paid_at) === thisMonth).reduce((sum, p) => sum + p.amount, 0)

  const filtered = list.filter((p) => {
    const q = search.trim().toLowerCase()
    const text = [p.description, p.category, p.suppliers?.name].filter(Boolean).join(" ").toLowerCase()
    return matchStatus(p.status, p.due_date, filter) && (!q || text.includes(q))
  })

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const amount = parseDecimal(form.amount)
    if (!form.description.trim()) return setFormError("Informe a descrição.")
    if (!(amount > 0)) return setFormError("Informe o valor.")
    if (!form.firstDue) return setFormError("Informe o vencimento.")
    try {
      await create.mutateAsync({
        supplierId: form.supplierId || null,
        description: form.description.trim(),
        category: form.category.trim() || null,
        amount,
        installments: Math.max(1, Number(form.installments) || 1),
        firstDue: form.firstDue,
        intervalDays: Math.max(1, Number(form.interval) || 30),
      })
      setCreateOpen(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível lançar.")
    }
  }

  function handlePay(p: Payable) {
    if (window.confirm(`Marcar como paga: ${p.description} (${formatBRL(p.amount)})?`)) pay.mutate(p.id)
  }

  return (
    <div className="space-y-6">
      <MetricGrid
        metrics={[
          { title: "Em aberto", value: formatBRL(openTotal), detail: `${openList.length} conta(s) em aberto`, icon: <Wallet /> },
          { title: "Vencido", value: formatBRL(overdue), detail: "Contas vencidas e não pagas", icon: <AlertTriangle />, tone: overdue > 0 ? "danger" : "" },
          { title: "Próximos 7 dias", value: formatBRL(next7), detail: "A vencer nos próximos 7 dias", icon: <ReceiptText />, tone: next7 > 0 ? "warning" : "" },
          { title: "Pago no mês", value: formatBRL(paidMonth), detail: "Contas pagas neste mês", icon: <CheckCircle2 />, tone: "success" },
        ]}
      />

      <SectionCard
        title="Contas a pagar"
        footer={`Exibindo ${filtered.length} de ${list.length} conta(s). O recebimento de pedidos de compra lança as parcelas aqui.`}
        actions={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="w-full pl-9 sm:w-60" placeholder="Descrição, categoria, fornecedor" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select aria-label="Situação" className="w-40" value={filter} onValueChange={setFilter} options={statusFilterOptions} />
            <Button
              type="button"
              onClick={() => {
                setForm({ supplierId: "", description: "", category: "", amount: "", installments: "1", firstDue: addDaysKey(30), interval: "30" })
                setFormError(null)
                setCreateOpen(true)
              }}
            >
              <Plus className="size-4" />
              Nova conta
            </Button>
          </>
        }
      >
        {payables.isLoading ? (
          <StateBlock type="loading" title="Carregando contas a pagar" />
        ) : payables.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={payables.error.message} />
        ) : filtered.length === 0 ? (
          <StateBlock title="Nenhuma conta encontrada" description={list.length ? "Ajuste os filtros." : "Lance despesas ou receba pedidos de compra."} />
        ) : (
          <DataTable head={["Vencimento", "Descrição", "Parcela", "Valor", "Situação", ""]}>
            {filtered.map((p) => (
              <tr key={p.id} className={rowClass}>
                <td className={cellClass}>{formatDateBR(p.due_date)}</td>
                <td className={cellClass}>
                  <div className="font-medium">{p.description}</div>
                  <div className="text-xs text-muted-foreground">
                    {[p.suppliers?.name, p.category].filter(Boolean).join(" · ") || "-"}
                  </div>
                </td>
                <td className={cellClass}>{p.installment_no}/{p.installments_total}</td>
                <td className={cn(cellClass, "font-medium")}>{formatBRL(p.amount)}</td>
                <td className={cellClass}>{dueBadge(p.status, p.due_date)}</td>
                <td className={cellClass}>
                  {p.status === "open" ? (
                    <div className="flex justify-end gap-1">
                      <Button type="button" size="sm" disabled={pay.isPending} onClick={() => handlePay(p)}>
                        <CheckCircle2 className="size-3.5" />
                        Pagar
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        aria-label="Cancelar conta"
                        disabled={cancel.isPending}
                        onClick={() => {
                          if (window.confirm(`Cancelar: ${p.description}?`)) cancel.mutate(p.id)
                        }}
                      >
                        <Ban className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </SectionCard>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nova conta a pagar</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => void submitCreate(e)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Descrição *">
                <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </Field>
              <Field label="Categoria">
                <Input placeholder="Aluguel, energia, salários..." value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
              </Field>
            </div>
            <Field label="Fornecedor">
              <Select
                value={form.supplierId}
                onValueChange={(v) => setForm((f) => ({ ...f, supplierId: v }))}
                options={[{ value: "", label: "Sem fornecedor" }, ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))]}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Valor total (R$) *">
                <Input inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
              </Field>
              <Field label="Parcelas">
                <Input type="number" min={1} max={60} value={form.installments} onChange={(e) => setForm((f) => ({ ...f, installments: e.target.value }))} />
              </Field>
              <Field label="Intervalo (dias)">
                <Input type="number" min={1} value={form.interval} onChange={(e) => setForm((f) => ({ ...f, interval: e.target.value }))} />
              </Field>
              <Field label="1º vencimento *">
                <Input type="date" value={form.firstDue} onChange={(e) => setForm((f) => ({ ...f, firstDue: e.target.value }))} />
              </Field>
            </div>
            <FormError message={formError} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={create.isPending}>Lançar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ================================================================ lançamentos

function EntriesTab() {
  const entries = useFinanceEntries()
  const create = useCreateFinanceEntry()
  const remove = useDeleteFinanceEntry()
  const [month, setMonth] = useState(todayKey().slice(0, 7))
  const [form, setForm] = useState({ kind: "expense", category: "", description: "", amount: "", entry_date: todayKey(), status: "paid" })
  const [formError, setFormError] = useState<string | null>(null)

  const list = (entries.data ?? []).filter((e) => e.entry_date.startsWith(month))
  const income = list.filter((e) => e.kind === "income").reduce((s, e) => s + e.amount, 0)
  const expense = list.filter((e) => e.kind === "expense").reduce((s, e) => s + e.amount, 0)
  const pending = list.filter((e) => e.status === "pending").reduce((s, e) => s + e.amount, 0)
  const months = Array.from(new Set([todayKey().slice(0, 7), ...(entries.data ?? []).map((e) => e.entry_date.slice(0, 7))])).sort().reverse()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const amount = parseDecimal(form.amount)
    if (!form.category.trim()) return setFormError("Informe a categoria.")
    if (!(amount > 0)) return setFormError("Informe o valor.")
    try {
      await create.mutateAsync({
        kind: form.kind as "income" | "expense",
        category: form.category.trim(),
        description: form.description.trim() || null,
        amount,
        entry_date: form.entry_date || todayKey(),
        status: form.status as "paid" | "pending",
      })
      setForm((f) => ({ ...f, description: "", amount: "" }))
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível salvar.")
    }
  }

  return (
    <div className="space-y-6">
      <MetricGrid
        metrics={[
          { title: "Entradas", value: formatBRL(income), detail: "Receitas avulsas no mês", icon: <ArrowUpCircle />, tone: "success" },
          { title: "Saídas", value: formatBRL(expense), detail: "Despesas avulsas no mês", icon: <ArrowDownCircle /> },
          { title: "Resultado", value: formatBRL(income - expense), detail: "Entradas menos saídas", icon: <Wallet />, tone: income - expense < 0 ? "danger" : "" },
          { title: "Pendentes", value: formatBRL(pending), detail: "Lançamentos ainda não pagos", icon: <AlertTriangle />, tone: pending > 0 ? "warning" : "" },
        ]}
      />

      <SectionCard title="Novo lançamento">
        <form className="grid gap-3 md:grid-cols-[130px_1fr_1fr_130px_150px_130px_auto] md:items-end" onSubmit={(e) => void submit(e)}>
          <Field label="Tipo">
            <Select value={form.kind} onValueChange={(v) => setForm((f) => ({ ...f, kind: v }))} options={[{ value: "expense", label: "Saída" }, { value: "income", label: "Entrada" }]} />
          </Field>
          <Field label="Categoria *">
            <Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
          </Field>
          <Field label="Descrição">
            <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </Field>
          <Field label="Valor (R$) *">
            <Input inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
          </Field>
          <Field label="Data">
            <Input type="date" value={form.entry_date} onChange={(e) => setForm((f) => ({ ...f, entry_date: e.target.value }))} />
          </Field>
          <Field label="Situação">
            <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))} options={[{ value: "paid", label: "Pago" }, { value: "pending", label: "Pendente" }]} />
          </Field>
          <Button type="submit" disabled={create.isPending}>
            <Plus className="size-4" />
            Lançar
          </Button>
        </form>
        <div className="pt-3">
          <FormError message={formError} />
        </div>
      </SectionCard>

      <SectionCard
        title="Lançamentos do mês"
        actions={
          <Select
            aria-label="Mês"
            className="w-40"
            value={month}
            onValueChange={setMonth}
            options={months.map((m) => ({ value: m, label: `${m.slice(5, 7)}/${m.slice(0, 4)}` }))}
          />
        }
      >
        {entries.isLoading ? (
          <StateBlock type="loading" title="Carregando lançamentos" />
        ) : entries.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={entries.error.message} />
        ) : list.length === 0 ? (
          <StateBlock title="Nenhum lançamento no mês" description="Registre despesas e receitas que não vêm do PDV nem de compras." />
        ) : (
          <DataTable head={["Data", "Categoria", "Descrição", "Valor", "Situação", ""]}>
            {list.map((e) => (
              <tr key={e.id} className={rowClass}>
                <td className={cellClass}>{formatDateBR(e.entry_date)}</td>
                <td className={cellClass}>{e.category}</td>
                <td className={cn(cellClass, "text-muted-foreground")}>{e.description ?? "-"}</td>
                <td className={cn(cellClass, "font-medium", e.kind === "income" ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
                  {e.kind === "income" ? "+" : "−"} {formatBRL(e.amount)}
                </td>
                <td className={cellClass}>
                  <Badge variant={e.status === "paid" ? "outline" : "secondary"}>{e.status === "paid" ? "Pago" : "Pendente"}</Badge>
                </td>
                <td className={cellClass}>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="destructive"
                      aria-label="Excluir lançamento"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`Excluir o lançamento ${e.category} de ${formatBRL(e.amount)}?`)) remove.mutate(e.id)
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}

// ================================================================ conciliação

type Candidate = { type: "receivable" | "payable" | "entry"; id: string; label: string; amount: number }

function BankTab() {
  const accounts = useBankAccounts()
  const createAccount = useCreateBankAccount()
  const [accountId, setAccountId] = useState("")
  const activeAccount = accountId || accounts.data?.[0]?.id || ""
  const lines = useStatementLines(activeAccount || null)
  const addLines = useCreateStatementLines()
  const deleteLine = useDeleteStatementLine()
  const reconcile = useReconcileLine()
  const unreconcile = useUnreconcileLine()
  const receivables = useReceivables()
  const payables = usePayables()
  const entries = useFinanceEntries()

  const [newAccount, setNewAccount] = useState("")
  const [paste, setPaste] = useState("")
  const [pasteError, setPasteError] = useState<string | null>(null)
  const [matching, setMatching] = useState<BankStatementLine | null>(null)
  const [choice, setChoice] = useState("")

  const candidates = useMemo<Candidate[]>(() => {
    const list: Candidate[] = []
    for (const r of receivables.data ?? []) {
      if (r.status === "cancelled") continue
      list.push({ type: "receivable", id: r.id, amount: r.paid_amount || r.amount, label: `Receber · ${r.customers?.name ?? ""} · ${formatDateBR(r.due_date)}` })
    }
    for (const p of payables.data ?? []) {
      if (p.status === "cancelled") continue
      list.push({ type: "payable", id: p.id, amount: -p.amount, label: `Pagar · ${p.description} · ${formatDateBR(p.due_date)}` })
    }
    for (const e of entries.data ?? []) {
      list.push({ type: "entry", id: e.id, amount: e.kind === "income" ? e.amount : -e.amount, label: `Lançamento · ${e.category} · ${formatDateBR(e.entry_date)}` })
    }
    return list
  }, [receivables.data, payables.data, entries.data])

  const lineList = lines.data ?? []
  const pendingCount = lineList.filter((l) => !l.reconciled).length

  function candidateLabel(line: BankStatementLine) {
    if (!line.matched_id) return null
    return candidates.find((c) => c.id === line.matched_id)?.label ?? "Lançamento vinculado"
  }

  async function submitPaste() {
    setPasteError(null)
    const { rows, errors } = parseStatementText(paste)
    if (errors.length) return setPasteError(`Linhas com formato inválido: ${errors.join(", ")}. Use data;descrição;valor.`)
    if (!rows.length) return setPasteError("Cole ao menos uma linha.")
    try {
      await addLines.mutateAsync(rows.map((row) => ({ ...row, account_id: activeAccount })))
      setPaste("")
    } catch (error) {
      setPasteError(error instanceof Error ? error.message : "Não foi possível adicionar.")
    }
  }

  const sameAmount = matching
    ? candidates.filter((c) => Math.abs(c.amount - matching.amount) < 0.005)
    : []
  const others = matching ? candidates.filter((c) => !sameAmount.includes(c)) : []

  return (
    <div className="space-y-6">
      <SectionCard
        title="Contas bancárias"
        actions={
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (newAccount.trim()) createAccount.mutate(newAccount.trim(), { onSuccess: () => setNewAccount("") })
            }}
          >
            <Input className="w-full sm:w-56" placeholder="Ex.: Banco do Brasil - CC" value={newAccount} onChange={(e) => setNewAccount(e.target.value)} />
            <Button type="submit" variant="outline" disabled={createAccount.isPending || !newAccount.trim()}>
              <Plus className="size-4" />
              Adicionar
            </Button>
          </form>
        }
      >
        {accounts.isLoading ? (
          <StateBlock type="loading" title="Carregando contas" />
        ) : (accounts.data ?? []).length === 0 ? (
          <StateBlock title="Nenhuma conta bancária" description="Cadastre a conta para importar o extrato e conciliar." />
        ) : (
          <div className="flex flex-wrap gap-2">
            {(accounts.data ?? []).map((account) => (
              <Button
                key={account.id}
                type="button"
                size="sm"
                variant={account.id === activeAccount ? "default" : "outline"}
                onClick={() => setAccountId(account.id)}
              >
                <Landmark className="size-3.5" />
                {account.name}
              </Button>
            ))}
          </div>
        )}
      </SectionCard>

      {activeAccount ? (
        <>
          <SectionCard title="Adicionar linhas do extrato">
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Uma linha por lançamento, no formato <code>data;descrição;valor</code> (ex.: <code>05/11/2026;PIX recebido Maria;150,00</code>). Saídas
                com valor negativo. Dá para colar direto de uma planilha.
              </p>
              <textarea
                className="min-h-24 w-full rounded-lg border bg-white px-2.5 py-2 font-mono text-xs outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 dark:bg-[color:var(--bg-surface)]"
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
              />
              <FormError message={pasteError} />
              <div className="flex justify-end">
                <Button type="button" disabled={addLines.isPending || !paste.trim()} onClick={() => void submitPaste()}>
                  Adicionar ao extrato
                </Button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Extrato" footer={`${lineList.length} linha(s), ${pendingCount} sem conciliar.`}>
            {lines.isLoading ? (
              <StateBlock type="loading" title="Carregando extrato" />
            ) : lines.isError ? (
              <StateBlock type="error" title="Erro ao carregar" description={lines.error.message} />
            ) : lineList.length === 0 ? (
              <StateBlock title="Extrato vazio" description="Adicione as linhas do extrato acima." />
            ) : (
              <DataTable head={["Data", "Descrição", "Valor", "Conciliação", ""]}>
                {lineList.map((line) => (
                  <tr key={line.id} className={rowClass}>
                    <td className={cellClass}>{formatDateBR(line.line_date)}</td>
                    <td className={cellClass}>{line.description ?? "-"}</td>
                    <td className={cn(cellClass, "font-medium", line.amount >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
                      {formatBRL(line.amount)}
                    </td>
                    <td className={cn(cellClass, "text-xs")}>
                      {line.reconciled ? (
                        <span className="text-emerald-700 dark:text-emerald-300">{candidateLabel(line)}</span>
                      ) : (
                        <Badge variant="secondary">Pendente</Badge>
                      )}
                    </td>
                    <td className={cellClass}>
                      <div className="flex justify-end gap-1">
                        {line.reconciled ? (
                          <Button type="button" size="sm" variant="outline" disabled={unreconcile.isPending} onClick={() => unreconcile.mutate(line.id)}>
                            <Unlink className="size-3.5" />
                            Desfazer
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setMatching(line)
                              setChoice("")
                            }}
                          >
                            <Link2 className="size-3.5" />
                            Conciliar
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="destructive"
                          aria-label="Excluir linha"
                          disabled={deleteLine.isPending}
                          onClick={() => {
                            if (window.confirm("Excluir esta linha do extrato?")) deleteLine.mutate(line.id)
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </SectionCard>
        </>
      ) : null}

      <Dialog open={Boolean(matching)} onOpenChange={(open) => !open && setMatching(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Conciliar linha do extrato</DialogTitle>
          </DialogHeader>
          {matching ? (
            <div className="space-y-4">
              <div className="rounded-lg border bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
                {formatDateBR(matching.line_date)} · {matching.description ?? "Sem descrição"} · <strong>{formatBRL(matching.amount)}</strong>
              </div>
              <Field label="Vincular a">
                <Select
                  value={choice}
                  onValueChange={setChoice}
                  placeholder="Escolha o lançamento"
                  options={[
                    ...sameAmount.map((c) => ({ value: `${c.type}:${c.id}`, label: `✓ ${c.label} · ${formatBRL(c.amount)}` })),
                    ...others.map((c) => ({ value: `${c.type}:${c.id}`, label: `${c.label} · ${formatBRL(c.amount)}` })),
                  ]}
                />
              </Field>
              <p className="text-xs text-muted-foreground">
                {sameAmount.length
                  ? `${sameAmount.length} lançamento(s) com o mesmo valor aparecem primeiro (✓).`
                  : "Nenhum lançamento com o mesmo valor. Confira ou registre um lançamento avulso."}
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setMatching(null)}>Cancelar</Button>
                <Button
                  type="button"
                  disabled={!choice || reconcile.isPending}
                  onClick={() => {
                    const [type, id] = choice.split(":") as [Candidate["type"], string]
                    reconcile.mutate({ lineId: matching.id, type, id }, { onSuccess: () => setMatching(null) })
                  }}
                >
                  Conciliar
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ================================================================ página

export function FinancePage() {
  const { profile } = useAuth()
  const can = (perm: Parameters<typeof canAccessUser>[1]) => Boolean(profile && canAccessUser(profile, perm))
  const canReceivables = can("pos_sales") || can("customers")
  const canPayables = can("pos_sales")
  const canAccounting = can("reports")

  const tabs = [
    canReceivables && { key: "receivables" as Tab, label: "A receber", icon: HandCoins },
    canPayables && { key: "payables" as Tab, label: "A pagar", icon: ReceiptText },
    canAccounting && { key: "entries" as Tab, label: "Lançamentos", icon: Wallet },
    canAccounting && { key: "bank" as Tab, label: "Conciliação", icon: Landmark },
  ].filter(Boolean) as Array<{ key: Tab; label: string; icon: typeof Wallet }>

  const [tab, setTab] = useState<Tab | null>(null)
  const current = tab && tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key
  const refresh = useRefresh(["receivables", "payables", "finance-entries", "bank-accounts", "statement-lines", "customer-credit"])

  return (
    <>
      <PageHeader
        large
        title="Financeiro"
        description="Contas a receber e a pagar, lançamentos avulsos e conciliação bancária."
        action={
          <Button variant="outline" size="icon" type="button" aria-label="Atualizar" onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
        }
      />
      <div className="space-y-6 p-6">
        {!current ? (
          <StateBlock title="Acesso restrito" description="Seu perfil não tem acesso ao financeiro." />
        ) : (
          <>
            <ViewTabs tabs={tabs} value={current} onChange={setTab} />
            {current === "receivables" ? <ReceivablesTab /> : null}
            {current === "payables" ? <PayablesTab /> : null}
            {current === "entries" ? <EntriesTab /> : null}
            {current === "bank" ? <BankTab /> : null}
          </>
        )}
      </div>
    </>
  )
}
