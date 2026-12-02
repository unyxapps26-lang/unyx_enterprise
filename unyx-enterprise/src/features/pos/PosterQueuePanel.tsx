import {
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react"

import { Select } from "@/components/ui/select"
import type { Product } from "@/types/domain"

import type { PosterQueueItem, PosterTemplate } from "./posterModel"
import { PosterProductPicker } from "./PosterProductPicker"
import { SHEET_HEADERS } from "./posterSheet"

// Aba Fila: cartazes montados (um por página no PDF), produtos do cadastro e planilha.
export function PosterQueuePanel({
  queue,
  templates,
  activeTemplateId,
  editingQueueId,
  exporting,
  importingSheet,
  sheetTemplateId,
  onAddCurrent,
  onCancelEditing,
  onAddProducts,
  onSheetTemplateChange,
  onImportSheet,
  onDownloadSheetTemplate,
  onEdit,
  onDuplicate,
  onMove,
  onRemove,
  onExport,
  onClear,
}: {
  queue: PosterQueueItem[]
  templates: PosterTemplate[]
  activeTemplateId: string | null
  editingQueueId: string | null
  exporting: "png" | "pdf" | null
  importingSheet: boolean
  sheetTemplateId: string
  onAddCurrent: () => void
  onCancelEditing: () => void
  onAddProducts: (products: Product[]) => void
  onSheetTemplateChange: (templateId: string) => void
  onImportSheet: (file: File) => void
  onDownloadSheetTemplate: () => void
  onEdit: (item: PosterQueueItem) => void
  onDuplicate: (item: PosterQueueItem) => void
  onMove: (id: string, direction: -1 | 1) => void
  onRemove: (id: string) => void
  onExport: () => void
  onClear: () => void
}) {
  return (
    <div className="space-y-3">
      <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-3">
        <p className="text-xs font-semibold text-slate-100">Fila de cartazes</p>
        <p className="text-[0.65rem] leading-4 text-slate-400">
          Monte vários cartazes e gere um único PDF, com um cartaz por página.
        </p>
        <button
          type="button"
          disabled={!activeTemplateId}
          onClick={onAddCurrent}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-primary text-xs font-medium text-primary-foreground disabled:opacity-40"
        >
          <Plus className="size-4" />
          {editingQueueId ? "Salvar alterações na fila" : "Adicionar cartaz atual à fila"}
        </button>
        {editingQueueId ? (
          <button
            type="button"
            onClick={() => onCancelEditing()}
            className="flex h-8 w-full items-center justify-center rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
          >
            Cancelar edição (voltar a adicionar novo)
          </button>
        ) : null}
      </section>

      <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-3">
        <p className="text-xs font-semibold text-slate-100">Produtos do cadastro</p>
        <p className="text-[0.65rem] leading-4 text-slate-400">
          Marque os produtos: cada um vira um cartaz na fila, no template aberto, com preço do cadastro.
        </p>
        {activeTemplateId ? (
          <PosterProductPicker mode="multi" onPick={onAddProducts} />
        ) : (
          <p className="text-xs text-slate-400">Escolha um template primeiro.</p>
        )}
      </section>

      <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-3">
        <p className="text-xs font-semibold text-slate-100">Importar planilha</p>
        <p className="text-[0.65rem] leading-4 text-slate-400">
          Cada linha vira um cartaz na fila, com o mesmo template. Colunas:{" "}
          {SHEET_HEADERS.slice(0, -1).join(", ")} e {SHEET_HEADERS.at(-1)}. Depois você edita cada um.
        </p>
        <div>
          <span className="text-[0.65rem] text-slate-400">Template dos cartazes</span>
          <Select
            tone="dark"
            className="mt-1 h-8 text-xs"
            aria-label="Template dos cartazes da planilha"
            value={sheetTemplateId || activeTemplateId || templates[0]?.id || ""}
            onValueChange={onSheetTemplateChange}
            placeholder="Escolha o template"
            options={templates.map((template) => ({ value: template.id, label: template.name }))}
          />
        </div>
        <label
          className={`flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-700 text-xs font-medium text-slate-100 hover:bg-slate-800 ${
            importingSheet || templates.length === 0 ? "pointer-events-none opacity-40" : ""
          }`}
        >
          {importingSheet ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
          Importar planilha (.xlsx ou .csv)
          <input
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            aria-label="Arquivo da planilha de cartazes"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void onImportSheet(file)
            }}
          />
        </label>
        <button
          type="button"
          onClick={onDownloadSheetTemplate}
          className="text-[0.65rem] text-slate-500 underline hover:text-slate-300"
        >
          Baixar planilha modelo
        </button>
      </section>

      {queue.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 px-3 py-6 text-center text-xs text-slate-400">
          Nenhum cartaz na fila. Monte um cartaz e clique em adicionar.
        </p>
      ) : (
        <div className="space-y-1.5">
          {queue.map((item, index) => {
            const template = templates.find((entry) => entry.id === item.templateId)
            const price = item.fields.preco_reais
              ? `R$ ${item.fields.preco_reais}${item.fields.preco_centavos ? `,${item.fields.preco_centavos}` : ""}`
              : ""
            return (
              <div
                key={item.id}
                className={`rounded-md border p-2 ${
                  editingQueueId === item.id
                    ? "border-primary bg-primary/10"
                    : "border-slate-800 bg-slate-900"
                }`}
              >
                <div className="flex items-start gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-semibold text-slate-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-100">
                      {item.fields.produto || "Sem nome"}
                    </p>
                    <p className="truncate text-[0.65rem] text-slate-400">
                      {template?.name ?? "Template removido"}
                      {price ? ` · ${price}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-1.5 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    title="Editar este cartaz"
                    aria-label={`Editar cartaz ${index + 1}`}
                    disabled={!template}
                    onClick={() => onEdit(item)}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Duplicar"
                    aria-label={`Duplicar cartaz ${index + 1}`}
                    onClick={() => onDuplicate(item)}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    <Copy className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Mover para cima"
                    aria-label={`Mover cartaz ${index + 1} para cima`}
                    disabled={index === 0}
                    onClick={() => onMove(item.id, -1)}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ChevronUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Mover para baixo"
                    aria-label={`Mover cartaz ${index + 1} para baixo`}
                    disabled={index === queue.length - 1}
                    onClick={() => onMove(item.id, 1)}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Remover da fila"
                    aria-label={`Remover cartaz ${index + 1} da fila`}
                    onClick={() => onRemove(item.id)}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-red-400/40 text-red-300 hover:bg-red-950/40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <button
        type="button"
        disabled={queue.length === 0 || exporting !== null}
        onClick={() => void onExport()}
        className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-primary text-xs font-medium text-white hover:bg-primary/20 disabled:opacity-40"
      >
        {exporting === "pdf" ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <FileDown className="size-4" />
        )}
        Exportar PDF da fila ({queue.length} {queue.length === 1 ? "página" : "páginas"})
      </button>
      {queue.length > 0 ? (
        <button
          type="button"
          onClick={onClear}
          className="flex h-8 w-full items-center justify-center gap-2 rounded-md border border-red-500/40 text-xs font-medium text-red-300 hover:bg-red-500/10"
        >
          <Trash2 className="size-4" />
          Limpar fila inteira ({queue.length})
        </button>
      ) : null}
    </div>
  )
}
