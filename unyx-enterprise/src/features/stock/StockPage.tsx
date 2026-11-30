import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  History,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Warehouse as WarehouseIcon,
} from "lucide-react"

import { toast } from "sonner"

import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import {
  useApplyInventory,
  useRegisterStockMovement,
  useSaveWarehouse,
  useStockBalances,
  useStockLots,
  useStockMovements,
  useTransferStock,
  useWarehouses,
} from "@/hooks/useErp"
import { useBranches, useProducts } from "@/hooks/useUnyxData"
import { formatDateBR, formatDateTimeBR } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { StockKind, Warehouse } from "@/services/erpApi"
import type { Product } from "@/types/domain"

import { daysUntil, formatBRL, formatQty, parseDecimal, useRefresh } from "../erp/helpers"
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

type Tab = "balances" | "movements" | "lots" | "inventory" | "warehouses"

const kindLabel: Record<StockKind, string> = {
  opening: "Saldo inicial",
  in: "Entrada",
  out: "Saída",
  adjust: "Ajuste",
  inventory: "Inventário",
  transfer_in: "Transferência (entrada)",
  transfer_out: "Transferência (saída)",
  return: "Devolução",
  auto: "Venda / edição",
}

function productItems(products: Product[]) {
  return products.map((p) => ({ id: p.id, label: p.name, hint: p.sku || p.barcode }))
}

// ================================================================ saldos

function BalancesTab({ products, warehouses }: { products: Product[]; warehouses: Warehouse[] }) {
  const [warehouseId, setWarehouseId] = useState("")
  const [search, setSearch] = useState("")
  const [onlyAlerts, setOnlyAlerts] = useState(false)
  const balances = useStockBalances(warehouseId || null)

  const rows = useMemo(() => {
    const byProduct = new Map<string, number>()
    for (const b of balances.data ?? []) byProduct.set(b.product_id, (byProduct.get(b.product_id) ?? 0) + b.quantity)
    return products
      .filter((p) => p.active !== false)
      .map((p) => {
        const qty = warehouseId ? byProduct.get(p.id) ?? 0 : byProduct.has(p.id) ? byProduct.get(p.id)! : Number(p.stock_quantity ?? 0)
        const min = Number((p as Product & { min_stock_quantity?: number | null }).min_stock_quantity ?? 0)
        const max = (p as Product & { max_stock_quantity?: number | null }).max_stock_quantity ?? null
        const status = qty <= 0 ? "zero" : min > 0 && qty < min ? "low" : max != null && max > 0 && qty > max ? "high" : "ok"
        return { product: p, qty, min, max, status, value: qty * Number(p.cost_price ?? 0) }
      })
  }, [balances.data, products, warehouseId])

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase()
    const text = [r.product.name, r.product.sku, r.product.barcode, r.product.category].filter(Boolean).join(" ").toLowerCase()
    return (!q || text.includes(q)) && (!onlyAlerts || r.status !== "ok")
  })

  const zero = rows.filter((r) => r.status === "zero").length
  const low = rows.filter((r) => r.status === "low").length
  const totalValue = rows.reduce((s, r) => s + Math.max(0, r.value), 0)

  return (
    <div className="space-y-6">
      <MetricGrid
        metrics={[
          { title: "Produtos", value: rows.length, detail: "Produtos ativos", icon: <Package /> },
          { title: "Valor em estoque", value: formatBRL(totalValue), detail: "Saldo × custo atual", icon: <Boxes /> },
          { title: "Abaixo do mínimo", value: low, detail: "Saldo menor que o estoque mínimo", icon: <AlertTriangle />, tone: low > 0 ? "warning" : "" },
          { title: "Sem saldo", value: zero, detail: "Saldo zerado ou negativo", icon: <AlertTriangle />, tone: zero > 0 ? "danger" : "" },
        ]}
      />
      <SectionCard
        title="Saldos"
        footer={`Exibindo ${filtered.length} de ${rows.length} produto(s).`}
        actions={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="w-full pl-9 sm:w-60" placeholder="Nome, SKU, código de barras" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select
              aria-label="Depósito"
              className="w-48"
              value={warehouseId}
              onValueChange={setWarehouseId}
              options={[{ value: "", label: "Todos os depósitos" }, ...warehouses.map((w) => ({ value: w.id, label: w.name }))]}
            />
            <Button type="button" variant={onlyAlerts ? "default" : "outline"} onClick={() => setOnlyAlerts((v) => !v)}>
              <AlertTriangle className="size-4" />
              Só alertas
            </Button>
          </>
        }
      >
        {balances.isLoading ? (
          <StateBlock type="loading" title="Carregando saldos" />
        ) : balances.isError ? (
          <StateBlock type="error" title="Erro ao carregar saldos" description={balances.error.message} />
        ) : filtered.length === 0 ? (
          <StateBlock title="Nenhum produto" description={rows.length ? "Ajuste os filtros." : "Cadastre produtos no PDV para controlar o estoque."} />
        ) : (
          <DataTable head={["Produto", "Saldo", "Mín. / Máx.", "Custo", "Valor", "Situação"]}>
            {filtered.map((r) => (
              <tr key={r.product.id} className={rowClass}>
                <td className={cellClass}>
                  <div className="font-medium">{r.product.name}</div>
                  <div className="text-xs text-muted-foreground">{[r.product.sku, r.product.category].filter(Boolean).join(" · ") || "-"}</div>
                </td>
                <td className={cn(cellClass, "font-semibold")}>{formatQty(r.qty, r.product.unit)}</td>
                <td className={cn(cellClass, "text-xs text-muted-foreground")}>
                  {r.min ? formatQty(r.min) : "-"} / {r.max ? formatQty(r.max) : "-"}
                </td>
                <td className={cellClass}>{formatBRL(r.product.cost_price)}</td>
                <td className={cellClass}>{formatBRL(r.value)}</td>
                <td className={cellClass}>
                  {r.status === "zero" ? (
                    <Badge variant="destructive">Sem saldo</Badge>
                  ) : r.status === "low" ? (
                    <Badge>Abaixo do mínimo</Badge>
                  ) : r.status === "high" ? (
                    <Badge variant="secondary">Acima do máximo</Badge>
                  ) : (
                    <Badge variant="outline">OK</Badge>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}

// ================================================================ movimentações

function MovementsTab({ products, warehouses }: { products: Product[]; warehouses: Warehouse[] }) {
  const movements = useStockMovements()
  const register = useRegisterStockMovement()
  const transfer = useTransferStock()
  const [search, setSearch] = useState("")
  const [kindFilter, setKindFilter] = useState("")

  const [moveOpen, setMoveOpen] = useState(false)
  const [move, setMove] = useState({ productId: "", kind: "in", quantity: "", warehouseId: "", lotCode: "", expiresOn: "", unitCost: "", reason: "" })
  const [moveError, setMoveError] = useState<string | null>(null)

  const [transferOpen, setTransferOpen] = useState(false)
  const [tr, setTr] = useState({ productId: "", fromId: "", toId: "", quantity: "", reason: "" })
  const [trError, setTrError] = useState<string | null>(null)

  const list = (movements.data ?? []).filter((m) => {
    const q = search.trim().toLowerCase()
    const text = [m.products?.name, m.reason, m.lot_code, m.warehouses?.name].filter(Boolean).join(" ").toLowerCase()
    return (!q || text.includes(q)) && (!kindFilter || m.kind === kindFilter)
  })

  async function submitMove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMoveError(null)
    const quantity = parseDecimal(move.quantity)
    if (!move.productId) return setMoveError("Escolha o produto.")
    if (Number.isNaN(quantity) || quantity === 0) return setMoveError("Informe a quantidade.")
    if (move.kind !== "adjust" && quantity < 0) return setMoveError("Use quantidade positiva. Para corrigir para menos, use Ajuste.")
    const unitCost = move.unitCost ? parseDecimal(move.unitCost) : null
    try {
      await register.mutateAsync({
        productId: move.productId,
        kind: move.kind as "in" | "out" | "adjust",
        quantity,
        warehouseId: move.warehouseId || null,
        lotCode: move.lotCode.trim() || null,
        expiresOn: move.expiresOn || null,
        unitCost: unitCost != null && !Number.isNaN(unitCost) ? unitCost : null,
        reason: move.reason.trim() || null,
      })
      setMoveOpen(false)
    } catch (error) {
      setMoveError(error instanceof Error ? error.message : "Não foi possível registrar.")
    }
  }

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setTrError(null)
    const quantity = parseDecimal(tr.quantity)
    if (!tr.productId || !tr.fromId || !tr.toId) return setTrError("Escolha o produto e os dois depósitos.")
    if (!(quantity > 0)) return setTrError("Informe a quantidade.")
    try {
      await transfer.mutateAsync({ productId: tr.productId, fromId: tr.fromId, toId: tr.toId, quantity, reason: tr.reason.trim() || null })
      setTransferOpen(false)
    } catch (error) {
      setTrError(error instanceof Error ? error.message : "Não foi possível transferir.")
    }
  }

  const warehouseOptions = warehouses.filter((w) => w.active).map((w) => ({ value: w.id, label: w.name }))

  return (
    <div className="space-y-6">
      <SectionCard
        title="Movimentações"
        footer={`Últimas ${movements.data?.length ?? 0} movimentações. Vendas e cancelamentos do PDV entram automaticamente.`}
        actions={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="w-full pl-9 sm:w-56" placeholder="Produto, motivo, lote" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select
              aria-label="Tipo"
              className="w-48"
              value={kindFilter}
              onValueChange={setKindFilter}
              options={[{ value: "", label: "Todos os tipos" }, ...Object.entries(kindLabel).map(([value, label]) => ({ value, label }))]}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (warehouses.filter((w) => w.active).length < 2) {
                  toast.info("Para transferir, cadastre ao menos dois depósitos ativos na aba Depósitos.")
                  return
                }
                setTr({ productId: "", fromId: warehouses[0]?.id ?? "", toId: warehouses[1]?.id ?? "", quantity: "", reason: "" })
                setTrError(null)
                setTransferOpen(true)
              }}
            >
              <ArrowLeftRight className="size-4" />
              Transferir
            </Button>
            <Button
              type="button"
              onClick={() => {
                setMove({ productId: "", kind: "in", quantity: "", warehouseId: "", lotCode: "", expiresOn: "", unitCost: "", reason: "" })
                setMoveError(null)
                setMoveOpen(true)
              }}
            >
              <Plus className="size-4" />
              Nova movimentação
            </Button>
          </>
        }
      >
        {movements.isLoading ? (
          <StateBlock type="loading" title="Carregando movimentações" />
        ) : movements.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={movements.error.message} />
        ) : list.length === 0 ? (
          <StateBlock title="Nenhuma movimentação" description="Entradas, saídas, ajustes e vendas aparecem aqui." />
        ) : (
          <DataTable head={["Data", "Produto", "Tipo", "Quantidade", "Depósito", "Detalhes"]}>
            {list.map((m) => (
              <tr key={m.id} className={rowClass}>
                <td className={cn(cellClass, "text-xs")}>{formatDateTimeBR(m.created_at)}</td>
                <td className={cn(cellClass, "font-medium")}>{m.products?.name ?? "-"}</td>
                <td className={cellClass}>
                  <Badge variant="secondary">{kindLabel[m.kind] ?? m.kind}</Badge>
                </td>
                <td className={cn(cellClass, "font-semibold", m.quantity >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
                  {m.quantity > 0 ? "+" : ""}
                  {formatQty(m.quantity, m.products?.unit)}
                </td>
                <td className={cellClass}>{m.warehouses?.name ?? "-"}</td>
                <td className={cn(cellClass, "text-xs text-muted-foreground")}>
                  {[m.reason, m.lot_code ? `Lote ${m.lot_code}` : null, m.expires_on ? `Val. ${formatDateBR(m.expires_on)}` : null, m.unit_cost ? `Custo ${formatBRL(m.unit_cost)}` : null]
                    .filter(Boolean)
                    .join(" · ") || "-"}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </SectionCard>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nova movimentação</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => void submitMove(e)}>
            <Field label="Produto *">
              <EntityPicker items={productItems(products)} value={move.productId} onChange={(id) => setMove((m) => ({ ...m, productId: id }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Tipo">
                <Select
                  value={move.kind}
                  onValueChange={(v) => setMove((m) => ({ ...m, kind: v }))}
                  options={[
                    { value: "in", label: "Entrada" },
                    { value: "out", label: "Saída" },
                    { value: "adjust", label: "Ajuste (+/−)" },
                  ]}
                />
              </Field>
              <Field label="Quantidade *">
                <Input inputMode="decimal" value={move.quantity} onChange={(e) => setMove((m) => ({ ...m, quantity: e.target.value }))} />
              </Field>
              <Field label="Depósito">
                <Select value={move.warehouseId} onValueChange={(v) => setMove((m) => ({ ...m, warehouseId: v }))} options={[{ value: "", label: "Padrão" }, ...warehouseOptions]} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Lote">
                <Input value={move.lotCode} onChange={(e) => setMove((m) => ({ ...m, lotCode: e.target.value }))} />
              </Field>
              <Field label="Validade">
                <Input type="date" value={move.expiresOn} onChange={(e) => setMove((m) => ({ ...m, expiresOn: e.target.value }))} />
              </Field>
              <Field label="Custo unitário (R$)">
                <Input inputMode="decimal" disabled={move.kind !== "in"} value={move.unitCost} onChange={(e) => setMove((m) => ({ ...m, unitCost: e.target.value }))} />
              </Field>
            </div>
            <Field label="Motivo">
              <Input placeholder="Ex.: perda, quebra, bonificação" value={move.reason} onChange={(e) => setMove((m) => ({ ...m, reason: e.target.value }))} />
            </Field>
            <p className="text-xs text-muted-foreground">Entrada com custo atualiza o custo do produto. Ajuste aceita número negativo.</p>
            <FormError message={moveError} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMoveOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={register.isPending}>Registrar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Transferir entre depósitos</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => void submitTransfer(e)}>
            <Field label="Produto *">
              <EntityPicker items={productItems(products)} value={tr.productId} onChange={(id) => setTr((t) => ({ ...t, productId: id }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="De *">
                <Select value={tr.fromId} onValueChange={(v) => setTr((t) => ({ ...t, fromId: v }))} options={warehouseOptions} />
              </Field>
              <Field label="Para *">
                <Select value={tr.toId} onValueChange={(v) => setTr((t) => ({ ...t, toId: v }))} options={warehouseOptions} />
              </Field>
              <Field label="Quantidade *">
                <Input inputMode="decimal" value={tr.quantity} onChange={(e) => setTr((t) => ({ ...t, quantity: e.target.value }))} />
              </Field>
            </div>
            <Field label="Motivo">
              <Input value={tr.reason} onChange={(e) => setTr((t) => ({ ...t, reason: e.target.value }))} />
            </Field>
            <FormError message={trError} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={transfer.isPending}>Transferir</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ================================================================ lotes

function LotsTab() {
  const lots = useStockLots()
  const [window_, setWindow] = useState("60")
  const list = (lots.data ?? []).filter((lot) => {
    if (window_ === "all") return true
    const d = daysUntil(lot.expires_on)
    return d != null && d <= Number(window_)
  })
  const expired = (lots.data ?? []).filter((lot) => (daysUntil(lot.expires_on) ?? 1) < 0).length
  const soon = (lots.data ?? []).filter((lot) => {
    const d = daysUntil(lot.expires_on)
    return d != null && d >= 0 && d <= 30
  }).length

  return (
    <div className="space-y-6">
      <MetricGrid
        metrics={[
          { title: "Lotes com saldo", value: lots.data?.length ?? 0, detail: "Lotes com quantidade maior que zero", icon: <Boxes /> },
          { title: "Vencidos", value: expired, detail: "Validade já passou", icon: <AlertTriangle />, tone: expired > 0 ? "danger" : "" },
          { title: "Vencem em 30 dias", value: soon, detail: "Priorize a venda", icon: <CalendarClock />, tone: soon > 0 ? "warning" : "" },
        ]}
      />
      <SectionCard
        title="Lotes e validade"
        actions={
          <Select
            aria-label="Janela"
            className="w-52"
            value={window_}
            onValueChange={setWindow}
            options={[
              { value: "30", label: "Vencendo em 30 dias" },
              { value: "60", label: "Vencendo em 60 dias" },
              { value: "90", label: "Vencendo em 90 dias" },
              { value: "all", label: "Todos os lotes" },
            ]}
          />
        }
      >
        {lots.isLoading ? (
          <StateBlock type="loading" title="Carregando lotes" />
        ) : lots.isError ? (
          <StateBlock type="error" title="Erro ao carregar" description={lots.error.message} />
        ) : list.length === 0 ? (
          <StateBlock title="Nenhum lote nesta janela" description="Lotes são criados nas entradas com código de lote." />
        ) : (
          <DataTable head={["Validade", "Produto", "Lote", "Depósito", "Saldo"]}>
            {list.map((lot) => {
              const d = daysUntil(lot.expires_on)
              return (
                <tr key={lot.id} className={rowClass}>
                  <td className={cellClass}>
                    <div>{formatDateBR(lot.expires_on)}</div>
                    {d != null ? (
                      d < 0 ? (
                        <Badge variant="destructive">Vencido há {-d} dia(s)</Badge>
                      ) : d <= 30 ? (
                        <Badge>Em {d} dia(s)</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Em {d} dia(s)</span>
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">Sem validade</span>
                    )}
                  </td>
                  <td className={cn(cellClass, "font-medium")}>{lot.products?.name ?? "-"}</td>
                  <td className={cellClass}>{lot.lot_code}</td>
                  <td className={cellClass}>{lot.warehouses?.name ?? "-"}</td>
                  <td className={cn(cellClass, "font-semibold")}>{formatQty(lot.quantity, lot.products?.unit)}</td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </SectionCard>
    </div>
  )
}

// ================================================================ inventário

function InventoryTab({ products, warehouses }: { products: Product[]; warehouses: Warehouse[] }) {
  const [warehouseId, setWarehouseId] = useState("")
  const active = warehouseId || warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || ""
  const balances = useStockBalances(active || null)
  const applyInventory = useApplyInventory()
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState("")
  const [reason, setReason] = useState("Inventário")

  const balanceOf = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of balances.data ?? []) map.set(b.product_id, b.quantity)
    return map
  }, [balances.data])

  const list = products.filter((p) => {
    const q = search.trim().toLowerCase()
    return p.active !== false && (!q || [p.name, p.sku, p.barcode].filter(Boolean).join(" ").toLowerCase().includes(q))
  })

  const typed = Object.entries(counts).filter(([, value]) => value.trim() !== "")
  const differences = typed.filter(([id, value]) => {
    const n = parseDecimal(value)
    return !Number.isNaN(n) && n !== (balanceOf.get(id) ?? 0)
  }).length

  function apply() {
    const parsed = typed.map(([product_id, value]) => ({ product_id, counted: parseDecimal(value) }))
    if (parsed.some((c) => Number.isNaN(c.counted) || c.counted < 0)) {
      window.alert("Há contagens inválidas. Use números maiores ou iguais a zero.")
      return
    }
    if (!window.confirm(`Aplicar o inventário? ${differences} produto(s) terão o saldo ajustado.`)) return
    applyInventory.mutate(
      { warehouseId: active, counts: parsed, reason: reason.trim() || "Inventário" },
      { onSuccess: () => setCounts({}) }
    )
  }

  return (
    <SectionCard
      title="Inventário (contagem)"
      footer="Digite só o que contou; produtos em branco não mudam. A diferença vira um ajuste de inventário."
      actions={
        <>
          <Select aria-label="Depósito" className="w-48" value={active} onValueChange={(v) => { setWarehouseId(v); setCounts({}) }} options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="w-full pl-9 sm:w-56" placeholder="Buscar produto" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </>
      }
    >
      {!active ? (
        <StateBlock title="Nenhum depósito" description="Cadastre um depósito na aba Depósitos." />
      ) : balances.isLoading ? (
        <StateBlock type="loading" title="Carregando saldos" />
      ) : (
        <div className="space-y-4">
          <DataTable head={["Produto", "Saldo no sistema", "Contado", "Diferença"]}>
            {list.map((p) => {
              const system = balanceOf.get(p.id) ?? 0
              const raw = counts[p.id] ?? ""
              const counted = raw.trim() ? parseDecimal(raw) : null
              const diff = counted != null && !Number.isNaN(counted) ? counted - system : null
              return (
                <tr key={p.id} className={rowClass}>
                  <td className={cn(cellClass, "font-medium")}>{p.name}</td>
                  <td className={cellClass}>{formatQty(system, p.unit)}</td>
                  <td className={cellClass}>
                    <Input className="w-28" inputMode="decimal" value={raw} onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))} />
                  </td>
                  <td className={cn(cellClass, "font-semibold", diff == null || diff === 0 ? "text-muted-foreground" : diff > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
                    {diff == null ? "-" : `${diff > 0 ? "+" : ""}${formatQty(diff)}`}
                  </td>
                </tr>
              )
            })}
          </DataTable>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-end">
            <Field label="Motivo" className="sm:w-64">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Button type="button" disabled={typed.length === 0 || applyInventory.isPending} onClick={apply}>
              <ClipboardCheck className="size-4" />
              Aplicar inventário ({differences} diferença(s))
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

// ================================================================ depósitos

function WarehousesTab({ warehouses }: { warehouses: Warehouse[] }) {
  const branches = useBranches()
  const save = useSaveWarehouse()
  const [editing, setEditing] = useState<Warehouse | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: "", branch_id: "", is_default: false, active: true })
  const [error, setError] = useState<string | null>(null)

  function openForm(w: Warehouse | null) {
    setEditing(w)
    setForm(w ? { name: w.name, branch_id: w.branch_id ?? "", is_default: w.is_default, active: w.active } : { name: "", branch_id: "", is_default: warehouses.length === 0, active: true })
    setError(null)
    setOpen(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim()) return setError("Informe o nome.")
    try {
      await save.mutateAsync({ id: editing?.id, name: form.name.trim(), branch_id: form.branch_id || null, is_default: form.is_default, active: form.active })
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.")
    }
  }

  const branchName = (id: string | null) => (branches.data ?? []).find((b) => b.id === id)?.name ?? "Toda a empresa"

  return (
    <SectionCard
      title="Depósitos"
      footer="O depósito padrão recebe as vendas do PDV e as entradas sem depósito informado."
      actions={
        <Button type="button" onClick={() => openForm(null)}>
          <Plus className="size-4" />
          Novo depósito
        </Button>
      }
    >
      {warehouses.length === 0 ? (
        <StateBlock title="Nenhum depósito" description="O depósito Principal é criado na primeira movimentação, ou cadastre agora." />
      ) : (
        <DataTable head={["Nome", "Filial", "Situação", ""]}>
          {warehouses.map((w) => (
            <tr key={w.id} className={rowClass}>
              <td className={cn(cellClass, "font-medium")}>
                {w.name} {w.is_default ? <Badge variant="outline">Padrão</Badge> : null}
              </td>
              <td className={cellClass}>{branchName(w.branch_id)}</td>
              <td className={cellClass}>
                <Badge variant={w.active ? "outline" : "secondary"}>{w.active ? "Ativo" : "Inativo"}</Badge>
              </td>
              <td className={cellClass}>
                <div className="flex justify-end">
                  <Button type="button" size="icon-sm" variant="outline" aria-label={`Editar ${w.name}`} onClick={() => openForm(w)}>
                    <Pencil className="size-3.5" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar depósito" : "Novo depósito"}</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => void submit(e)}>
            <Field label="Nome *">
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </Field>
            <Field label="Filial">
              <Select
                value={form.branch_id}
                onValueChange={(v) => setForm((f) => ({ ...f, branch_id: v }))}
                options={[{ value: "", label: "Toda a empresa" }, ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
              />
            </Field>
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <input type="checkbox" checked={form.is_default} onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))} />
              Depósito padrão
            </label>
            <label className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
              Ativo
            </label>
            {form.is_default && !editing?.is_default && warehouses.some((w) => w.is_default) ? (
              <Notice>O depósito padrão atual deixará de ser o padrão.</Notice>
            ) : null}
            <FormError message={error} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={save.isPending}>Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SectionCard>
  )
}

// ================================================================ página

export function StockPage() {
  const products = useProducts(null)
  const warehouses = useWarehouses()
  const [tab, setTab] = useState<Tab>("balances")
  const refresh = useRefresh(["stock-balances", "stock-movements", "stock-lots", "warehouses", "pos-products"])

  const productList = products.data ?? []
  const warehouseList = warehouses.data ?? []

  return (
    <>
      <PageHeader
        large
        title="Estoque"
        description="Saldos por depósito, movimentações, lotes e validade, inventário e transferências."
        action={
          <Button variant="outline" size="icon" type="button" aria-label="Atualizar" onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
        }
      />
      <div className="space-y-6 p-6">
        <ViewTabs
          tabs={[
            { key: "balances", label: "Saldos", icon: Boxes },
            { key: "movements", label: "Movimentações", icon: History },
            { key: "lots", label: "Lotes e validade", icon: CalendarClock },
            { key: "inventory", label: "Inventário", icon: ClipboardCheck },
            { key: "warehouses", label: "Depósitos", icon: WarehouseIcon },
          ]}
          value={tab}
          onChange={setTab}
        />
        {products.isLoading || warehouses.isLoading ? (
          <StateBlock type="loading" title="Carregando estoque" />
        ) : products.isError ? (
          <StateBlock type="error" title="Erro ao carregar produtos" description={products.error.message} />
        ) : warehouses.isError ? (
          <StateBlock type="error" title="Erro ao carregar depósitos" description={warehouses.error.message} />
        ) : tab === "balances" ? (
          <BalancesTab products={productList} warehouses={warehouseList} />
        ) : tab === "movements" ? (
          <MovementsTab products={productList} warehouses={warehouseList} />
        ) : tab === "lots" ? (
          <LotsTab />
        ) : tab === "inventory" ? (
          <InventoryTab products={productList} warehouses={warehouseList} />
        ) : (
          <WarehousesTab warehouses={warehouseList} />
        )}
      </div>
    </>
  )
}
