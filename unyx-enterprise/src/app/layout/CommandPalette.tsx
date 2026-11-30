import { useMemo, useState, type KeyboardEvent } from "react"
import { CornerDownLeft, Lock, Search, Star } from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import { matchesQuery } from "./navFavorites"

export interface PaletteItem {
  to: string
  label: string
  group: string
  description?: string
  icon: LucideIcon
  locked?: boolean
}

/** Busca rápida (Ctrl+K): vai para qualquer tela digitando o nome; ★ fixa na barra. */
export function CommandPalette({
  open,
  onOpenChange,
  items,
  recent,
  favorites,
  onToggleFavorite,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  items: PaletteItem[]
  recent: string[]
  favorites: string[]
  onToggleFavorite: (path: string) => void
  onSelect: (path: string) => void
}) {
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)

  const results = useMemo(() => {
    if (!query.trim()) {
      // Sem busca: fixados, depois recentes, depois o resto.
      const order = [...favorites, ...recent.filter((p) => !favorites.includes(p))]
      const ranked = order.map((p) => items.find((i) => i.to === p)).filter((i): i is PaletteItem => Boolean(i))
      return [...ranked, ...items.filter((i) => !order.includes(i.to))]
    }
    return items.filter((i) => matchesQuery(`${i.label} ${i.group} ${i.description ?? ""}`, query))
  }, [items, query, favorites, recent])

  function choose(path: string) {
    onSelect(path)
    onOpenChange(false)
    setQuery("")
    setActive(0)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((i) => Math.min(results.length - 1, i + 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault()
      choose(results[active].to)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setQuery("")
          setActive(0)
        }
      }}
    >
      <DialogContent className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">Buscar tela</DialogTitle>
        <DialogDescription className="sr-only">Digite o nome da tela e pressione Enter.</DialogDescription>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder="Buscar tela... (ex.: estoque, clientes, caixa)"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-1">
          {results.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhuma tela encontrada.</p>
          ) : (
            results.map((item, index) => {
              const fav = favorites.includes(item.to)
              return (
                <div
                  key={item.to}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item.to)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm",
                    index === active ? "bg-[color:var(--bg-surface-soft)]" : ""
                  )}
                >
                  <item.icon className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      {item.label}
                      {item.locked ? <Lock className="size-3 text-muted-foreground" aria-label="Fora do plano" /> : null}
                    </div>
                    {item.description ? <div className="truncate text-xs text-muted-foreground">{item.description}</div> : null}
                  </div>
                  <span className="hidden text-[10px] uppercase tracking-wide text-muted-foreground sm:block">{item.group}</span>
                  <button
                    type="button"
                    aria-label={fav ? `Desafixar ${item.label}` : `Fixar ${item.label} na barra`}
                    title={fav ? "Desafixar da barra" : "Fixar na barra"}
                    onClick={(event) => {
                      event.stopPropagation()
                      onToggleFavorite(item.to)
                    }}
                    className="rounded p-1 text-muted-foreground hover:text-amber-500"
                  >
                    <Star className={cn("size-4", fav && "fill-amber-400 text-amber-500")} />
                  </button>
                  {index === active ? <CornerDownLeft className="size-3.5 text-muted-foreground" /> : null}
                </div>
              )
            })
          )}
        </div>
        <div className="border-t px-3 py-2 text-[11px] text-muted-foreground">
          ↑↓ para escolher · Enter para abrir · ★ fixa até 5 telas na barra
        </div>
      </DialogContent>
    </Dialog>
  )
}
