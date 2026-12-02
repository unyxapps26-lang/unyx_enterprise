import { useState } from "react"
import { FileDown, LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select } from "@/components/ui/select"

import { PAPER_SIZES_MM, type PaperOrientation, type PaperPreset } from "./posterEditorCore"
import { paperSizeMm, pdfPlan, sheetOptions, type PdfOptions, type SheetChoice } from "./posterPdf"

const PAPERS: PaperPreset[] = ["a6", "a5", "a4", "a3", "a2", "a1"]

function Segmented<Value extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: Value
  options: Array<{ value: Value; label: string }>
  onChange: (value: Value) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`h-8 rounded-md px-2 text-xs font-medium transition-colors ${
            value === option.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

/**
 * Antes de gerar o PDF: o que imprimir, tamanho do cartaz e folha da impressora
 * (vários cartazes por folha, com marcas de corte).
 */
export function PosterPdfDialog({
  initial,
  queueCount,
  orientation,
  dpi,
  busy,
  onClose,
  onGenerate,
}: {
  initial: PdfOptions
  queueCount: number
  orientation: PaperOrientation
  dpi: number
  busy: boolean
  onClose: () => void
  onGenerate: (options: PdfOptions) => void
}) {
  const [options, setOptions] = useState<PdfOptions>(initial)
  const set = <Key extends keyof PdfOptions>(key: Key, value: PdfOptions[Key]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  const poster = paperSizeMm(options.paper, orientation)
  const sheets = sheetOptions(poster)
  // Folha que não comporta o cartaz escolhido volta a "uma página por cartaz".
  const sheet: SheetChoice = sheets.some((item) => item.sheet === options.sheet) ? options.sheet : "same"
  const imposition = sheets.find((item) => item.sheet === sheet)?.imposition ?? null
  const source = queueCount > 0 ? options.source : "current"
  const fillSheet = source === "current" && Boolean(imposition) && options.fillSheet
  const vectorAllowed = source === "current" && sheet === "same"
  const quality = vectorAllowed ? options.quality : "print"
  const plan = pdfPlan({
    posters: source === "queue" ? queueCount : 1,
    perSheet: imposition?.perSheet ?? 1,
    fillSheet,
  })
  const paperLabel = PAPER_SIZES_MM[options.paper].label
  const final: PdfOptions = { source, paper: options.paper, sheet, fillSheet, quality }

  const summary = imposition
    ? `${plan.copies} ${plan.copies === 1 ? "cartaz" : "cartazes"} ${paperLabel} em ${plan.pages} ${
        plan.pages === 1 ? "folha" : "folhas"
      } ${PAPER_SIZES_MM[sheet as PaperPreset].label} (${imposition.perSheet} por folha${
        imposition.scale < 0.995 ? `, reduzidos a ${Math.round(imposition.scale * 100)}% para caber na margem da impressora` : ""
      }), com marcas de corte.`
    : `${plan.pages} ${plan.pages === 1 ? "página" : "páginas"} ${paperLabel} (${poster.width} x ${poster.height} mm + sangria).`

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Gerar PDF</DialogTitle>
          <DialogDescription>Escolha o tamanho do cartaz e a folha em que vai imprimir.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {queueCount > 0 ? (
            <Row label="O que imprimir">
              <Segmented
                label="O que imprimir"
                value={source}
                onChange={(value) => set("source", value)}
                options={[
                  { value: "current", label: "Cartaz atual" },
                  { value: "queue", label: `Fila (${queueCount})` },
                ]}
              />
            </Row>
          ) : null}

          <Row label="Tamanho do cartaz">
            <Select
              aria-label="Tamanho do cartaz"
              value={options.paper}
              onValueChange={(value) => set("paper", value as PaperPreset)}
              options={PAPERS.map((paper) => {
                const size = paperSizeMm(paper, orientation)
                return { value: paper, label: `${PAPER_SIZES_MM[paper].label} · ${size.width} x ${size.height} mm` }
              })}
            />
          </Row>

          <Row label="Folha da impressora">
            <Select
              aria-label="Folha da impressora"
              value={sheet}
              onValueChange={(value) => set("sheet", value as SheetChoice)}
              options={[
                { value: "same", label: `Uma página por cartaz (${paperLabel})` },
                ...sheets.map(({ sheet: item, imposition: layout }) => ({
                  value: item,
                  label: `Folha ${PAPER_SIZES_MM[item].label} · ${layout.perSheet} por folha`,
                })),
              ]}
            />
          </Row>

          {source === "current" && imposition && imposition.perSheet > 1 ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={fillSheet}
                onChange={(event) => set("fillSheet", event.target.checked)}
              />
              Repetir o cartaz para encher a folha ({imposition.perSheet} cópias)
            </label>
          ) : null}

          {vectorAllowed ? (
            <Row label="Qualidade">
              <Segmented
                label="Qualidade"
                value={quality}
                onChange={(value) => set("quality", value)}
                options={[
                  { value: "print", label: `Fiel ao editor (${dpi} DPI)` },
                  { value: "vector", label: "Vetorial" },
                ]}
              />
            </Row>
          ) : null}
          {quality === "vector" ? (
            <p className="text-xs text-muted-foreground">
              Vetorial fica nítido em qualquer tamanho, mas troca fontes que não são padrão.
            </p>
          ) : null}

          <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-xs">
            {summary}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={() => onGenerate(final)} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <FileDown />}
            {busy ? "Gerando..." : "Gerar PDF"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
