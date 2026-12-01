import { useState } from "react"
import { Pencil, RotateCcw, Save, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"

import { MAX_SAVED_VERSIONS, type SavedPosterVersion } from "./posterModel"

// Situação do salvamento e versões salvas (aba Camadas).
export function PosterVersionsPanel({
  cloudStatus,
  cloudMessage,
  lastSavedAt,
  versions,
  canSave,
  onRetryCloud,
  onSave,
  onRename,
  onRestore,
  onDelete,
}: {
  cloudStatus: "loading" | "ready" | "error" | "local"
  cloudMessage: string | null
  lastSavedAt: string | null
  versions: SavedPosterVersion[]
  canSave: boolean
  onRetryCloud: () => void
  onSave: (name: string | undefined) => void
  onRename: (versionId: string, name: string | undefined) => void
  onRestore: (version: SavedPosterVersion) => void
  onDelete: (version: SavedPosterVersion) => void
}) {
  const [versionName, setVersionName] = useState("")
  const [renamingVersionId, setRenamingVersionId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")

  const save = () => {
    onSave(versionName.trim().slice(0, 60) || undefined)
    setVersionName("")
  }

  const commitRename = () => {
    if (!renamingVersionId) return
    onRename(renamingVersionId, renameValue.trim().slice(0, 60) || undefined)
    setRenamingVersionId(null)
  }

  return (
    <>
    <section className="rounded-lg border border-slate-800 bg-slate-900 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-100">{cloudStatus === "ready" ? "Sincronização na nuvem" : cloudStatus === "error" ? "Rascunho local" : "Rascunho"}</p>
          <p className="text-[0.65rem] text-slate-500">
            {cloudStatus === "error" ? "A nuvem não respondeu; as alterações ficam neste navegador e sobem quando ela voltar" : cloudMessage ? "Falha na nuvem; rascunho mantido neste dispositivo e reenviado na próxima alteração" : cloudStatus === "loading" ? "Carregando dados da nuvem" : cloudStatus === "ready" ? "Sincronização automática ativa" : lastSavedAt
              ? `Salvo as ${new Date(lastSavedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
              : "Preparando salvamento"}
          </p>
        </div>
        {cloudStatus === "error" ? (
          <button
            type="button"
            title={cloudMessage ?? undefined}
            onClick={onRetryCloud}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-700 px-2 text-[0.65rem] font-medium text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="size-3" />
            Tentar de novo
          </button>
        ) : (
          <Save className={`size-4 ${cloudMessage ? "text-amber-400" : "text-emerald-400"}`} />
        )}
      </div>
      <input
        type="text"
        value={versionName}
        maxLength={60}
        onChange={(event) => setVersionName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") save()
        }}
        placeholder="Nome da versão (opcional)"
        aria-label="Nome da versão"
        className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 w-full border-slate-700 bg-slate-950"
        onClick={save}
        disabled={!canSave}
      >
        <Save data-icon="inline-start" />
        Salvar versão
      </Button>
    </section>

    {versions.length > 0 ? (
      <section className="rounded-lg border border-slate-800 bg-slate-900 p-3">
        <p className="mb-2 text-xs font-semibold text-slate-100">
          Versões salvas <span className="font-normal text-slate-500">({versions.length}/{MAX_SAVED_VERSIONS})</span>
        </p>
        <div className="space-y-1.5">
          {versions.map((version) => (
            <div key={version.id} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRestore(version)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-slate-800 bg-slate-950 px-2 py-2 text-left text-xs text-slate-300 hover:border-slate-600"
              >
                {version.thumbnail ? (
                  <img
                    src={version.thumbnail}
                    alt=""
                    className="h-12 w-9 shrink-0 rounded-sm border border-slate-800 bg-white object-contain"
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-200">
                    {version.name ?? new Date(version.createdAt).toLocaleDateString("pt-BR")}
                  </span>
                  <span className="block text-slate-500">
                    {new Date(version.createdAt).toLocaleDateString("pt-BR")}{" "}
                    {new Date(version.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </span>
              </button>
              {renamingVersionId === version.id ? (
                <input
                  autoFocus
                  type="text"
                  value={renameValue}
                  maxLength={60}
                  aria-label="Novo nome da versão"
                  onChange={(event) => setRenameValue(event.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commitRename()
                    if (event.key === "Escape") setRenamingVersionId(null)
                  }}
                  className="w-28 rounded-md border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                />
              ) : null}
              <button
                type="button"
                title="Renomear versão"
                aria-label="Renomear versão salva"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (renamingVersionId === version.id) {
                    commitRename()
                  } else {
                    setRenameValue(version.name ?? "")
                    setRenamingVersionId(version.id)
                  }
                }}
                className="rounded-md border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:border-slate-600 hover:text-slate-200"
              >
                <Pencil className="size-3.5" />
              </button>
              <button
                type="button"
                title="Excluir versão"
                aria-label="Excluir versão salva"
                onClick={() => onDelete(version)}
                className="rounded-md border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:border-red-500/60 hover:text-red-400"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    ) : null}
    </>
  )
}
