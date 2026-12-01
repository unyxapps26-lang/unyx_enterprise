// Peças pequenas da tela do editor de cartazes.

import { Cloud, CloudOff, MoreHorizontal, Share2, LoaderCircle, Save, Trash2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// Ações do cartão de template ("…"). Só aparece quando há alguma ação permitida.
export function TemplateCardMenu({
  templateName,
  canDelete,
  canShare,
  canManageShared,
  onDelete,
  onShare,
  onSaveShared,
  onRemoveShared,
}: {
  templateName: string
  canDelete: boolean
  canShare: boolean
  canManageShared: boolean
  onDelete: () => void
  onShare: () => void
  onSaveShared: () => void
  onRemoveShared: () => void
}) {
  if (!canDelete && !canShare && !canManageShared) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Ações do template ${templateName}`}
          aria-label={`Ações do template ${templateName}`}
          className="absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-md border border-slate-700 bg-slate-950/90 text-slate-100 shadow hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MoreHorizontal className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]_svg]:size-4 [&_[role=menuitem]_svg]:shrink-0"
      >
        {canShare ? (
          <DropdownMenuItem onSelect={onShare}>
            <Share2 />
            Compartilhar com a filial
          </DropdownMenuItem>
        ) : null}
        {canManageShared ? (
          <>
            <DropdownMenuItem onSelect={onSaveShared}>
              <Save />
              Salvar layout atual na filial
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onRemoveShared} className="text-destructive">
              <Trash2 />
              Excluir da filial
            </DropdownMenuItem>
          </>
        ) : null}
        {canDelete ? (
          <DropdownMenuItem onSelect={onDelete} className="text-destructive">
            <Trash2 />
            Excluir template
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Situação do salvamento, sempre à vista na barra do cartaz.
export function SyncBadge({
  status,
  saving,
  failed,
  detail,
  onRetry,
}: {
  status: "loading" | "ready" | "error" | "local"
  saving: boolean
  failed: boolean
  detail: string | null
  onRetry: () => void
}) {
  const base = "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[0.7rem] font-medium"
  if (status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={`A nuvem não respondeu${detail ? ` (${detail})` : ""}. As alterações ficam neste navegador. Clique para tentar de novo.`}
        className={`${base} border-amber-500/60 text-slate-300 hover:bg-slate-800`}
      >
        <CloudOff className="size-3.5 text-amber-500" />
        Sem nuvem · tentar
      </button>
    )
  }
  // Texto em slate (o painel segue o tema claro/escuro); a cor de estado fica no ícone e na borda.
  const [label, title, tone, Icon] =
    status === "loading"
      ? ["Carregando", "Carregando seus cartazes da nuvem", "border-slate-700 text-slate-300", LoaderCircle]
      : status === "local"
        ? ["Neste navegador", "Sem conta da empresa: o rascunho fica só neste navegador", "border-slate-700 text-slate-300", Save]
        : saving
          ? ["Salvando", "Enviando as alterações para a nuvem", "border-slate-700 text-slate-300", LoaderCircle]
          : failed
            ? ["Falha ao salvar", `Não foi possível salvar na nuvem${detail ? ` (${detail})` : ""}. O rascunho segue neste navegador e é reenviado na próxima alteração.`, "border-amber-500/60 text-slate-300", CloudOff]
            : ["Salvo", "Alterações salvas na nuvem", "border-emerald-500/60 text-slate-300", Cloud]
  return (
    <span role="status" title={title} className={`${base} ${tone}`}>
      <Icon className={`size-3.5 ${Icon === LoaderCircle ? "animate-spin" : Icon === Cloud ? "text-emerald-500" : Icon === CloudOff ? "text-amber-500" : ""}`} />
      {label}
    </span>
  )
}
