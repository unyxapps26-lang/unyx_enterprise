import { useMemo, useState } from "react"
import { Check, LoaderCircle, PackageSearch, Plus } from "lucide-react"

import { useProducts } from "@/hooks/useUnyxData"
import { formatCurrency } from "@/lib/format"
import type { Product } from "@/types/domain"

import { matchesProductSearch } from "./posterSheet"

const VISIBLE_RESULTS = 8

/**
 * Busca no cadastro de produtos do PDV (filial atual). No modo "single" um clique preenche o
 * cartaz; no modo "multi" marca vários produtos para virarem cartazes na fila.
 */
export function PosterProductPicker({
  mode,
  onPick,
}: {
  mode: "single" | "multi"
  onPick: (products: Product[]) => void
}) {
  const { data: products = [], isLoading } = useProducts()
  const [query, setQuery] = useState("")
  const [picked, setPicked] = useState<string[]>([])

  const active = useMemo(() => products.filter((product) => product.active), [products])
  const results = useMemo(
    () => (query.trim() ? active.filter((product) => matchesProductSearch(product, query)) : []),
    [active, query]
  )
  const pickedProducts = active.filter((product) => picked.includes(product.id))

  const togglePicked = (id: string) =>
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))

  return (
    <div className="space-y-1.5">
      <label className="relative block">
        <PackageSearch className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={isLoading ? "Carregando produtos..." : "Buscar por nome ou código de barras"}
          aria-label="Buscar produto no cadastro"
          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
        {isLoading ? (
          <LoaderCircle className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-slate-500" />
        ) : null}
      </label>

      {query.trim() && !isLoading ? (
        results.length === 0 ? (
          <p className="px-1 text-xs text-slate-400">
            {active.length === 0
              ? "Nenhum produto ativo no cadastro desta filial."
              : "Nenhum produto encontrado."}
          </p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Produtos encontrados">
            {results.slice(0, VISIBLE_RESULTS).map((product) => {
              const selected = picked.includes(product.id)
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    aria-pressed={mode === "multi" ? selected : undefined}
                    onClick={() => {
                      if (mode === "multi") togglePicked(product.id)
                      else {
                        onPick([product])
                        setQuery("")
                      }
                    }}
                    className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors ${
                      selected ? "border-primary bg-primary/10" : "border-slate-800 bg-slate-900 hover:border-slate-600"
                    }`}
                  >
                    {mode === "multi" ? (
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                          selected ? "border-primary bg-primary text-primary-foreground" : "border-slate-600"
                        }`}
                      >
                        {selected ? <Check className="size-3" /> : null}
                      </span>
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-100">{product.name}</span>
                      <span className="block truncate text-slate-400">
                        {[product.brand, product.size_label, product.barcode].filter(Boolean).join(" · ") || product.unit}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-100">
                      {product.price > 0 ? formatCurrency(product.price) : "sem preço"}
                    </span>
                  </button>
                </li>
              )
            })}
            {results.length > VISIBLE_RESULTS ? (
              <li className="px-1 text-[0.65rem] text-slate-500">
                +{results.length - VISIBLE_RESULTS} produtos. Refine a busca para ver os demais.
              </li>
            ) : null}
          </ul>
        )
      ) : null}

      {mode === "multi" && pickedProducts.length > 0 ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPicked([])}
            className="h-8 rounded-md border border-slate-700 px-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={() => {
              onPick(pickedProducts)
              setPicked([])
              setQuery("")
            }}
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-3.5" />
            Adicionar {pickedProducts.length} à fila
          </button>
        </div>
      ) : null}
    </div>
  )
}
