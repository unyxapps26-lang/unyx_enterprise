import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  Ban,
  Contact,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import {
  useBranches,
  useCreateCustomer,
  useCustomers,
  useDeleteCustomer,
  useUpdateCustomer,
} from "@/hooks/useUnyxData"
import { usePriceTables } from "@/hooks/useErp"
import { formatCep, lookupCep } from "@/services/viaCep"
import { useAppStore } from "@/store/useAppStore"
import type { Customer, CustomerClass, CustomerStatus } from "@/types/domain"
import type { CustomerInput } from "@/services/unyxApi"

const textareaClass =
  "min-h-20 w-full rounded-lg border bg-white dark:bg-[color:var(--bg-surface)] px-2.5 py-2 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/50"

const statusLabel: Record<CustomerStatus, string> = {
  active: "Ativo",
  inactive: "Inativo",
  blocked: "Bloqueado",
}

const statusOptions: CustomerStatus[] = ["active", "inactive", "blocked"]

type CustomerForm = {
  branch_id: string
  name: string
  document: string
  phone: string
  email: string
  birth_date: string
  status: CustomerStatus
  postal_code: string
  address_line: string
  address_number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  reference: string
  notes: string
  marketing_opt_in: boolean
  credit_limit: string
  payment_terms_days: string
  customer_class: CustomerClass | ""
  price_table_id: string
  special_terms: string
  billing_same: boolean
  billing_postal_code: string
  billing_address_line: string
  billing_address_number: string
  billing_neighborhood: string
  billing_city: string
  billing_state: string
}

const classLabel: Record<CustomerClass, string> = {
  A: "A - preferencial",
  B: "B - regular",
  C: "C - atenção",
}

function moneyText(value: number | null | undefined) {
  return value ? String(value).replace(".", ",") : ""
}

function parseMoney(value: string) {
  const text = value.trim()
  if (!text) return 0
  return Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text)
}

function formatMoney(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function emptyForm(branchId?: string | null): CustomerForm {
  return {
    branch_id: branchId ?? "",
    name: "",
    document: "",
    phone: "",
    email: "",
    birth_date: "",
    status: "active",
    postal_code: "",
    address_line: "",
    address_number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
    reference: "",
    notes: "",
    marketing_opt_in: false,
    credit_limit: "",
    payment_terms_days: "",
    customer_class: "",
    price_table_id: "",
    special_terms: "",
    billing_same: true,
    billing_postal_code: "",
    billing_address_line: "",
    billing_address_number: "",
    billing_neighborhood: "",
    billing_city: "",
    billing_state: "",
  }
}

function buildForm(customer: Customer): CustomerForm {
  return {
    branch_id: customer.branch_id ?? "",
    name: customer.name,
    document: customer.document ?? "",
    phone: customer.phone ?? "",
    email: customer.email ?? "",
    birth_date: customer.birth_date ?? "",
    status: customer.status,
    postal_code: customer.postal_code ?? "",
    address_line: customer.address_line ?? "",
    address_number: customer.address_number ?? "",
    complement: customer.complement ?? "",
    neighborhood: customer.neighborhood ?? "",
    city: customer.city ?? "",
    state: customer.state ?? "",
    reference: customer.reference ?? "",
    notes: customer.notes ?? "",
    marketing_opt_in: customer.marketing_opt_in,
    credit_limit: moneyText(customer.credit_limit),
    payment_terms_days: customer.payment_terms_days != null ? String(customer.payment_terms_days) : "",
    customer_class: customer.customer_class ?? "",
    price_table_id: customer.price_table_id ?? "",
    special_terms: customer.special_terms ?? "",
    billing_same: !(customer.billing_postal_code || customer.billing_address_line || customer.billing_city),
    billing_postal_code: customer.billing_postal_code ?? "",
    billing_address_line: customer.billing_address_line ?? "",
    billing_address_number: customer.billing_address_number ?? "",
    billing_neighborhood: customer.billing_neighborhood ?? "",
    billing_city: customer.billing_city ?? "",
    billing_state: customer.billing_state ?? "",
  }
}

function formToInput(form: CustomerForm): CustomerInput {
  return {
    branch_id: form.branch_id || null,
    name: form.name.trim(),
    document: form.document.trim() || null,
    phone: form.phone.trim() || null,
    email: form.email.trim() || null,
    birth_date: form.birth_date || null,
    status: form.status,
    postal_code: form.postal_code.trim() || null,
    address_line: form.address_line.trim() || null,
    address_number: form.address_number.trim() || null,
    complement: form.complement.trim() || null,
    neighborhood: form.neighborhood.trim() || null,
    city: form.city.trim() || null,
    state: form.state.trim() || null,
    reference: form.reference.trim() || null,
    notes: form.notes.trim() || null,
    marketing_opt_in: form.marketing_opt_in,
    credit_limit: parseMoney(form.credit_limit),
    payment_terms_days: form.payment_terms_days.trim() ? Number(form.payment_terms_days) : null,
    customer_class: form.customer_class || null,
    price_table_id: form.price_table_id || null,
    special_terms: form.special_terms.trim() || null,
    billing_postal_code: form.billing_same ? null : form.billing_postal_code.trim() || null,
    billing_address_line: form.billing_same ? null : form.billing_address_line.trim() || null,
    billing_address_number: form.billing_same ? null : form.billing_address_number.trim() || null,
    billing_neighborhood: form.billing_same ? null : form.billing_neighborhood.trim() || null,
    billing_city: form.billing_same ? null : form.billing_city.trim() || null,
    billing_state: form.billing_same ? null : form.billing_state.trim() || null,
  }
}

function branchName(customer: Customer) {
  return customer.branches?.name ?? "Todas as filiais"
}

function hasAddress(customer: Customer) {
  return Boolean(customer.postal_code || customer.address_line || customer.city)
}

function statusBadgeVariant(status: CustomerStatus) {
  if (status === "active") return "outline"
  if (status === "blocked") return "destructive"
  return "secondary"
}

export function CustomersPage() {
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const branches = useBranches()
  const customers = useCustomers()
  const createCustomer = useCreateCustomer()
  const updateCustomer = useUpdateCustomer()
  const deleteCustomer = useDeleteCustomer()
  const priceTables = usePriceTables()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerForm>(() => emptyForm(selectedBranchId))
  const [formError, setFormError] = useState<string | null>(null)
  const [cepLoading, setCepLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<CustomerStatus | "all">("all")

  const customerList = useMemo(() => customers.data ?? [], [customers.data])
  const activeCount = customerList.filter((customer) => customer.status === "active").length
  const blockedCount = customerList.filter((customer) => customer.status === "blocked").length
  const withAddress = customerList.filter(hasAddress).length
  const withoutContact = customerList.filter(
    (customer) => !customer.phone && !customer.email
  ).length
  const filtersActive = Boolean(search.trim()) || statusFilter !== "all"

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return customerList.filter((customer) => {
      const matchesStatus = statusFilter === "all" || customer.status === statusFilter
      const searchable = [
        customer.customer_code,
        customer.name,
        customer.document,
        customer.phone,
        customer.email,
        customer.postal_code,
        customer.address_line,
        customer.neighborhood,
        customer.city,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return matchesStatus && (!q || searchable.includes(q))
    })
  }, [customerList, search, statusFilter])

  function setField<K extends keyof CustomerForm>(key: K, value: CustomerForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(selectedBranchId))
    setFormError(null)
    setDialogOpen(true)
  }

  function openEdit(customer: Customer) {
    setEditing(customer)
    setForm(buildForm(customer))
    setFormError(null)
    setDialogOpen(true)
  }

  async function fillAddressFromCep() {
    setFormError(null)
    setCepLoading(true)
    try {
      const address = await lookupCep(form.postal_code)
      setForm((current) => ({
        ...current,
        postal_code: address.cep,
        address_line: address.logradouro || current.address_line,
        complement: current.complement || address.complemento || "",
        neighborhood: address.bairro || current.neighborhood,
        city: address.localidade || current.city,
        state: address.uf || current.state,
      }))
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível buscar o CEP.")
    } finally {
      setCepLoading(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    const limit = parseMoney(form.credit_limit)
    if (!Number.isFinite(limit) || limit < 0) {
      setFormError("Limite de crédito inválido.")
      return
    }
    if (form.payment_terms_days.trim() && !/^\d+$/.test(form.payment_terms_days.trim())) {
      setFormError("Prazo de pagamento deve ser um número de dias.")
      return
    }

    try {
      if (editing) {
        await updateCustomer.mutateAsync({
          customerId: editing.id,
          values: formToInput(form),
        })
      } else {
        await createCustomer.mutateAsync(formToInput(form))
      }
      setDialogOpen(false)
      setEditing(null)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível salvar o cliente.")
    }
  }

  async function handleDelete(customer: Customer) {
    const confirmed = window.confirm(
      `Excluir o cliente ${customer.customer_code} - ${customer.name}?`
    )
    if (!confirmed) return
    await deleteCustomer.mutateAsync(customer.id)
  }

  return (
    <>
      <PageHeader
        large
        title="Clientes"
        description="Cadastro único de clientes para PDV, entregas e histórico comercial."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              type="button"
              onClick={() => void customers.refetch()}
              aria-label="Atualizar clientes"
            >
              <RefreshCw className="size-4" />
            </Button>
            <Button type="button" onClick={openCreate}>
              <Plus className="size-4" />
              Novo cliente
            </Button>
          </div>
        }
      />

      <div className="space-y-6 p-6">
        {customers.isLoading ? (
          <StateBlock type="loading" title="Carregando clientes" />
        ) : customers.isError ? (
          <StateBlock
            type="error"
            title="Erro ao carregar clientes"
            description={customers.error.message}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
              {[
                { title: "Clientes", value: customerList.length, detail: "Cadastrados na base", icon: <Contact />, tone: "" },
                { title: "Ativos", value: activeCount, detail: "Liberados para atendimento", icon: <Phone />, tone: "" },
                { title: "Com endereço", value: withAddress, detail: "Prontos para entrega", icon: <MapPin />, tone: "" },
                {
                  title: "Bloqueados",
                  value: blockedCount,
                  detail: "Requerem atenção",
                  icon: <ShieldAlert />,
                  tone: blockedCount > 0 ? "border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10" : "",
                },
                {
                  title: "Sem contato",
                  value: withoutContact,
                  detail: "Sem telefone ou email",
                  icon: <Ban />,
                  tone: withoutContact > 0 ? "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10" : "",
                },
              ].map((metric) => (
                <div
                  key={metric.title}
                  title={metric.detail}
                  className={`flex items-center gap-2 rounded-lg border bg-white dark:bg-[color:var(--bg-surface)] px-2.5 py-1.5 shadow-sm ${metric.tone}`}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-muted-foreground [&_svg]:size-3.5">
                    {metric.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
                      {metric.title}
                    </div>
                    <div className="text-base font-semibold leading-tight">{metric.value}</div>
                  </div>
                </div>
              ))}
            </div>

            <Card className="border bg-white dark:bg-[color:var(--bg-surface)] shadow-sm">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <CardTitle>Base de clientes</CardTitle>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        className="w-full pl-9 sm:w-72"
                        placeholder="Código, nome, telefone, CEP..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                    <Select
                      aria-label="Filtrar por status"
                      className="w-44"
                      value={statusFilter}
                      onValueChange={(value) => setStatusFilter(value as CustomerStatus | "all")}
                      options={[
                        { value: "all", label: "Todos os status" },
                        ...statusOptions.map((status) => ({ value: status, label: statusLabel[status] })),
                      ]}
                    />
                    {filtersActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setSearch("")
                          setStatusFilter("all")
                        }}
                      >
                        Limpar filtros
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className="pt-2 text-xs text-muted-foreground">
                  Exibindo {filteredCustomers.length} de {customerList.length} cliente(s).
                </div>
              </CardHeader>
              <CardContent>
                {filteredCustomers.length === 0 ? (
                  <StateBlock
                    title="Nenhum cliente encontrado"
                    description={
                      customerList.length === 0
                        ? "Cadastre clientes para agilizar vendas e entregas."
                        : "Ajuste os filtros para ver mais clientes."
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="px-4 py-3 font-medium">Código</th>
                          <th className="px-4 py-3 font-medium">Cliente</th>
                          <th className="px-4 py-3 font-medium">Contato</th>
                          <th className="px-4 py-3 font-medium">Endereço</th>
                          <th className="px-4 py-3 font-medium">Crédito</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustomers.map((customer) => (
                          <tr
                            key={customer.id}
                            className="border-b last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <td className="px-4 py-3 font-semibold">
                              {customer.customer_code}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium">{customer.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {branchName(customer)}
                                {customer.document ? ` - ${customer.document}` : ""}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="space-y-1 text-xs text-muted-foreground">
                                {customer.phone ? (
                                  <div className="flex items-center gap-1">
                                    <Phone className="size-3" />
                                    {customer.phone}
                                  </div>
                                ) : null}
                                {customer.email ? (
                                  <div className="flex items-center gap-1">
                                    <Mail className="size-3" />
                                    {customer.email}
                                  </div>
                                ) : null}
                                {!customer.phone && !customer.email ? "Sem contato" : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {hasAddress(customer) ? (
                                <div>
                                  <div>
                                    {customer.address_line ?? "Endereço"}
                                    {customer.address_number ? `, ${customer.address_number}` : ""}
                                  </div>
                                  <div>
                                    {customer.neighborhood ? `${customer.neighborhood} - ` : ""}
                                    {customer.city ?? ""}
                                    {customer.state ? `/${customer.state}` : ""}
                                  </div>
                                  {customer.postal_code ? (
                                    <div>{formatCep(customer.postal_code)}</div>
                                  ) : null}
                                </div>
                              ) : (
                                "Sem endereço"
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              {customer.credit_limit ? (
                                <div>
                                  <div className="font-medium">{formatMoney(customer.credit_limit)}</div>
                                  <div className="text-muted-foreground">
                                    {customer.payment_terms_days != null ? `${customer.payment_terms_days} dias` : "Prazo padrão"}
                                    {customer.customer_class ? ` · Classe ${customer.customer_class}` : ""}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Só à vista</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={statusBadgeVariant(customer.status)}>
                                {statusLabel[customer.status]}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  type="button"
                                  onClick={() => openEdit(customer)}
                                  aria-label={`Editar ${customer.name}`}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="icon"
                                  type="button"
                                  onClick={() => void handleDelete(customer)}
                                  disabled={deleteCustomer.isPending}
                                  aria-label={`Excluir ${customer.name}`}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar cliente" : "Cadastrar cliente"}</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            {editing ? (
              <div className="rounded-lg border bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm">
                Código do cliente: <strong>{editing.customer_code}</strong>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium">Nome *</span>
                <Input
                  required
                  value={form.name}
                  onChange={(event) => setField("name", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Status</span>
                <Select
                  value={form.status}
                  onValueChange={(value) => setField("status", value as CustomerStatus)}
                  options={statusOptions.map((status) => ({ value: status, label: statusLabel[status] }))}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Filial</span>
                <Select
                  value={form.branch_id}
                  onValueChange={(value) => setField("branch_id", value)}
                  options={[
                    { value: "", label: "Todas as filiais" },
                    ...(branches.data ?? []).map((branch) => ({ value: branch.id, label: branch.name })),
                  ]}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Documento</span>
                <Input
                  value={form.document}
                  onChange={(event) => setField("document", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Nascimento</span>
                <Input
                  type="date"
                  value={form.birth_date}
                  onChange={(event) => setField("birth_date", event.target.value)}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Telefone</span>
                <Input
                  value={form.phone}
                  onChange={(event) => setField("phone", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">E-mail</span>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) => setField("email", event.target.value)}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
              <label className="space-y-1 text-sm">
                <span className="font-medium">CEP</span>
                <Input
                  value={form.postal_code}
                  onChange={(event) => setField("postal_code", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Endereço</span>
                <Input
                  value={form.address_line}
                  onChange={(event) => setField("address_line", event.target.value)}
                />
              </label>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void fillAddressFromCep()}
                  disabled={cepLoading}
                >
                  <MapPin className="size-4" />
                  Buscar CEP
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Número</span>
                <Input
                  value={form.address_number}
                  onChange={(event) => setField("address_number", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Complemento</span>
                <Input
                  value={form.complement}
                  onChange={(event) => setField("complement", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Bairro</span>
                <Input
                  value={form.neighborhood}
                  onChange={(event) => setField("neighborhood", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Cidade</span>
                <Input
                  value={form.city}
                  onChange={(event) => setField("city", event.target.value)}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
              <label className="space-y-1 text-sm">
                <span className="font-medium">UF</span>
                <Input
                  maxLength={2}
                  value={form.state}
                  onChange={(event) => setField("state", event.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Referência</span>
                <Input
                  value={form.reference}
                  onChange={(event) => setField("reference", event.target.value)}
                />
              </label>
            </div>

            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={form.marketing_opt_in}
                onChange={(event) => setField("marketing_opt_in", event.target.checked)}
              />
              Aceita comunicados e ofertas
            </label>

            <fieldset className="space-y-3 rounded-lg border px-3 pb-3 pt-2">
              <legend className="px-1 text-sm font-semibold">Dados comerciais</legend>
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Limite de crédito (R$)</span>
                  <Input
                    inputMode="decimal"
                    placeholder="0 = só à vista"
                    value={form.credit_limit}
                    onChange={(event) => setField("credit_limit", event.target.value)}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Prazo (dias)</span>
                  <Input
                    inputMode="numeric"
                    placeholder="30"
                    value={form.payment_terms_days}
                    onChange={(event) => setField("payment_terms_days", event.target.value)}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Classe</span>
                  <Select
                    value={form.customer_class}
                    onValueChange={(value) => setField("customer_class", value as CustomerClass | "")}
                    options={[
                      { value: "", label: "Sem classe" },
                      ...(Object.keys(classLabel) as CustomerClass[]).map((key) => ({ value: key, label: classLabel[key] })),
                    ]}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Tabela de preço</span>
                  <Select
                    value={form.price_table_id}
                    onValueChange={(value) => setField("price_table_id", value)}
                    options={[
                      { value: "", label: "Preço do cadastro" },
                      ...(priceTables.data ?? [])
                        .filter((table) => table.active || table.id === form.price_table_id)
                        .map((table) => ({ value: table.id, label: table.name })),
                    ]}
                  />
                </label>
              </div>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Condições especiais</span>
                <Input
                  placeholder="Ex.: entrega grátis acima de R$ 500"
                  value={form.special_terms}
                  onChange={(event) => setField("special_terms", event.target.value)}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Venda a prazo exige limite de crédito. O prazo define o 1º vencimento das parcelas (padrão 30 dias).
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.billing_same}
                  onChange={(event) => setField("billing_same", event.target.checked)}
                />
                Endereço de cobrança igual ao endereço principal
              </label>
              {!form.billing_same ? (
                <div className="grid gap-3 sm:grid-cols-6">
                  <label className="space-y-1 text-sm sm:col-span-2">
                    <span className="font-medium">CEP de cobrança</span>
                    <Input value={form.billing_postal_code} onChange={(event) => setField("billing_postal_code", event.target.value)} />
                  </label>
                  <label className="space-y-1 text-sm sm:col-span-3">
                    <span className="font-medium">Endereço</span>
                    <Input value={form.billing_address_line} onChange={(event) => setField("billing_address_line", event.target.value)} />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Número</span>
                    <Input value={form.billing_address_number} onChange={(event) => setField("billing_address_number", event.target.value)} />
                  </label>
                  <label className="space-y-1 text-sm sm:col-span-2">
                    <span className="font-medium">Bairro</span>
                    <Input value={form.billing_neighborhood} onChange={(event) => setField("billing_neighborhood", event.target.value)} />
                  </label>
                  <label className="space-y-1 text-sm sm:col-span-3">
                    <span className="font-medium">Cidade</span>
                    <Input value={form.billing_city} onChange={(event) => setField("billing_city", event.target.value)} />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">UF</span>
                    <Input maxLength={2} value={form.billing_state} onChange={(event) => setField("billing_state", event.target.value)} />
                  </label>
                </div>
              ) : null}
            </fieldset>

            <label className="space-y-1 text-sm">
              <span className="font-medium">Observações</span>
              <textarea
                className={textareaClass}
                value={form.notes}
                onChange={(event) => setField("notes", event.target.value)}
              />
            </label>

            {formError ? (
              <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                {formError}
              </div>
            ) : null}

            {(createCustomer.error || updateCustomer.error) ? (
              <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                {createCustomer.error?.message ?? updateCustomer.error?.message}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                <Ban className="size-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createCustomer.isPending || updateCustomer.isPending}
              >
                {editing ? "Salvar cliente" : "Criar cliente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
