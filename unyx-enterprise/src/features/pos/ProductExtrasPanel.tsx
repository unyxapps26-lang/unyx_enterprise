import { useState } from "react"
import type { FormEvent } from "react"
import { Plus, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  useCreateProductPackaging,
  useDeleteProductPackaging,
  useProductCostHistory,
  useProductPackagings,
} from "@/hooks/useErp"
import { formatDateBR } from "@/lib/format"
import type { Product } from "@/types/domain"

import { formatBRL, formatQty, parseDecimal } from "../erp/helpers"
import { FormError } from "../erp/ui"

/** Embalagens de venda (caixa, fardo...) e histórico de custo, no diálogo de edição do produto. */
export function ProductExtrasPanel({ product, canSeeCosts }: { product: Product; canSeeCosts: boolean }) {
  const packagings = useProductPackagings(product.id)
  const history = useProductCostHistory(canSeeCosts ? product.id : null)
  const create = useCreateProductPackaging()
  const remove = useDeleteProductPackaging()
  const [form, setForm] = useState({ name: "", units: "", barcode: "", price: "" })
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const units = parseDecimal(form.units)
    const price = form.price.trim() ? parseDecimal(form.price) : null
    if (!form.name.trim()) return setError("Informe o nome da embalagem (ex.: Caixa com 12).")
    if (!(units > 0)) return setError("Informe quantas unidades a embalagem tem.")
    if (price != null && (Number.isNaN(price) || price < 0)) return setError("Preço inválido.")
    try {
      await create.mutateAsync({
        product_id: product.id,
        name: form.name.trim(),
        units,
        barcode: form.barcode.trim() || null,
        price,
      })
      setForm({ name: "", units: "", barcode: "", price: "" })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.")
    }
  }

  return (
    <div className="space-y-4 border-t pt-4">
      <section className="space-y-2">
        <div className="text-sm font-semibold">Embalagens</div>
        <p className="text-xs text-muted-foreground">
          Outras formas de vender o mesmo produto, com código de barras e preço próprios. Sem preço, vale unidades × preço unitário.
        </p>
        {(packagings.data ?? []).length > 0 ? (
          <div className="divide-y rounded-lg border text-sm">
            {(packagings.data ?? []).map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatQty(p.units, product.unit)}
                    {p.barcode ? ` · ${p.barcode}` : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-medium">{formatBRL(p.price ?? p.units * Number(product.price))}</div>
                  {p.price == null ? <div className="text-[10px] text-muted-foreground">calculado</div> : null}
                </div>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remover ${p.name}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(p.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        ) : null}
        <form className="grid gap-2 sm:grid-cols-[1fr_100px_1fr_110px_auto] sm:items-end" onSubmit={(e) => void submit(e)}>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-muted-foreground">Nome</span>
            <Input placeholder="Caixa com 12" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-muted-foreground">Unidades</span>
            <Input inputMode="decimal" value={form.units} onChange={(e) => setForm((f) => ({ ...f, units: e.target.value }))} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-muted-foreground">Código de barras</span>
            <Input value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-muted-foreground">Preço (R$)</span>
            <Input inputMode="decimal" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />
          </label>
          <Button type="submit" variant="outline" disabled={create.isPending}>
            <Plus className="size-4" />
            Adicionar
          </Button>
        </form>
        <FormError message={error} />
      </section>

      {canSeeCosts ? (
        <section className="space-y-2">
          <div className="text-sm font-semibold">Histórico de custo</div>
          {history.isLoading ? (
            <p className="text-xs text-muted-foreground">Carregando...</p>
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">Sem cotações nem compras recebidas deste produto.</p>
          ) : (
            <div className="divide-y rounded-lg border text-sm">
              {(history.data ?? []).slice(0, 10).map((row, index) => (
                <div key={`${row.happened_on}-${index}`} className="flex items-center gap-3 px-3 py-1.5">
                  <span className="w-24 text-xs text-muted-foreground">{formatDateBR(row.happened_on)}</span>
                  <Badge variant={row.source === "compra" ? "outline" : "secondary"}>
                    {row.source === "compra" ? "Compra" : "Cotação"}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate">{row.supplier_name ?? "-"}</span>
                  <span className="font-medium">{formatBRL(Number(row.unit_cost))}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  )
}
