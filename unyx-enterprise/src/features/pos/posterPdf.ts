// PDF para impressão do editor de cartazes.
//
// Um cartaz por página (no tamanho do cartaz, com sangria) ou vários cartazes por folha da
// impressora (ex.: 4 cartazes A6 numa folha A4), recortados no tamanho final, lado a lado,
// com marcas de corte na margem da folha.

import { PAPER_SIZES_MM, type PaperOrientation, type PaperPreset } from "./posterEditorCore"
import { rasterizeSvg } from "./posterSvg"

export type SheetChoice = "same" | PaperPreset

export type PdfOptions = {
  source: "current" | "queue"
  paper: PaperPreset
  sheet: SheetChoice
  /** Cartaz atual em várias cópias para encher a folha. */
  fillSheet: boolean
  quality: "print" | "vector"
}

// Margem da folha: a maioria das impressoras não imprime nos 5 mm da borda.
export const SHEET_MARGIN_MM = 8
const CROP_MARK_MM = 4
const CROP_GAP_MM = 1
const MAX_PAGE_PIXELS = 90_000_000
// Redução máxima aceita para o cartaz caber na área imprimível (ex.: 2 A5 numa A4 ficam a ~92%).
export const MIN_IMPOSITION_SCALE = 0.9

export type Imposition = {
  sheetWidthMm: number
  sheetHeightMm: number
  cols: number
  rows: number
  perSheet: number
  originXMm: number
  originYMm: number
  cellWidthMm: number
  cellHeightMm: number
  /** 1 = tamanho real; menor que 1 quando o cartaz foi reduzido para caber na margem. */
  scale: number
}

export function paperSizeMm(paper: PaperPreset, orientation: PaperOrientation) {
  const preset = PAPER_SIZES_MM[paper]
  return orientation === "portrait"
    ? { width: preset.width, height: preset.height }
    : { width: preset.height, height: preset.width }
}

/**
 * Quantos cartazes cabem na área imprimível da folha, de pé ou deitada. Aceita reduzir o
 * cartaz até MIN_IMPOSITION_SCALE; null se nem um cabe.
 */
export function sheetImposition(
  poster: { width: number; height: number },
  sheetPaper: PaperPreset,
  marginMm = SHEET_MARGIN_MM
): Imposition | null {
  const base = PAPER_SIZES_MM[sheetPaper]
  let best: Imposition | null = null
  for (const [sheetWidthMm, sheetHeightMm] of [
    [base.width, base.height],
    [base.height, base.width],
  ]) {
    const availableWidth = sheetWidthMm - marginMm * 2
    const availableHeight = sheetHeightMm - marginMm * 2
    const cols = Math.floor(availableWidth / (poster.width * MIN_IMPOSITION_SCALE))
    const rows = Math.floor(availableHeight / (poster.height * MIN_IMPOSITION_SCALE))
    const perSheet = cols * rows
    if (perSheet < 1) continue
    const scale = Math.min(1, availableWidth / (cols * poster.width), availableHeight / (rows * poster.height))
    // Mais cartazes por folha vence; no empate, o que reduz menos.
    if (best && (perSheet < best.perSheet || (perSheet === best.perSheet && scale <= best.scale))) continue
    const cellWidthMm = poster.width * scale
    const cellHeightMm = poster.height * scale
    best = {
      sheetWidthMm,
      sheetHeightMm,
      cols,
      rows,
      perSheet,
      originXMm: (sheetWidthMm - cols * cellWidthMm) / 2,
      originYMm: (sheetHeightMm - rows * cellHeightMm) / 2,
      cellWidthMm,
      cellHeightMm,
      scale,
    }
  }
  return best
}

/** Folhas possíveis para o cartaz: só as em que cabe ao menos um, já com a contagem. */
export function sheetOptions(poster: { width: number; height: number }) {
  return (["a4", "a3"] as PaperPreset[]).flatMap((sheet) => {
    const imposition = sheetImposition(poster, sheet)
    return imposition ? [{ sheet, imposition }] : []
  })
}

/** Cópias e páginas do PDF para o resumo da janela. */
export function pdfPlan(input: {
  posters: number
  perSheet: number
  fillSheet: boolean
}) {
  const perSheet = Math.max(1, input.perSheet)
  const copies = input.fillSheet ? Math.max(input.posters, perSheet) : input.posters
  return { copies, pages: Math.max(1, Math.ceil(copies / perSheet)) }
}

const mmToPt = (mm: number) => (mm / 25.4) * 72

async function posterCanvas(markup: string, widthMm: number, heightMm: number, dpi: number) {
  const width = (widthMm / 25.4) * dpi
  const height = (heightMm / 25.4) * dpi
  const scale = Math.min(1, Math.sqrt(MAX_PAGE_PIXELS / (width * height)))
  return rasterizeSvg(markup, Math.round(width * scale), Math.round(height * scale))
}

/** Recorta a sangria: só o tamanho final do cartaz vai para a folha. */
function trimCanvas(source: HTMLCanvasElement, bleedMm: number, totalWidthMm: number, totalHeightMm: number) {
  const pxPerMmX = source.width / totalWidthMm
  const pxPerMmY = source.height / totalHeightMm
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(source.width - 2 * bleedMm * pxPerMmX)
  canvas.height = Math.round(source.height - 2 * bleedMm * pxPerMmY)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas indisponível para exportação.")
  context.drawImage(source, -bleedMm * pxPerMmX, -bleedMm * pxPerMmY)
  return canvas
}

export async function buildPrintPdf(input: {
  /** SVG de cada cartaz (já no papel escolhido), na ordem das cópias. */
  markups: string[]
  paperWidthMm: number
  paperHeightMm: number
  bleedMm: number
  dpi: number
  imposition: Imposition | null
}) {
  const { jsPDF } = await import("jspdf")
  const totalWidthMm = input.paperWidthMm + input.bleedMm * 2
  const totalHeightMm = input.paperHeightMm + input.bleedMm * 2
  // Cópias iguais (encher a folha) são rasterizadas uma vez só.
  const images = new Map<string, string>()
  const imageFor = async (markup: string) => {
    const cached = images.get(markup)
    if (cached) return cached
    const canvas = await posterCanvas(markup, totalWidthMm, totalHeightMm, input.dpi)
    const output = input.imposition ? trimCanvas(canvas, input.bleedMm, totalWidthMm, totalHeightMm) : canvas
    const dataUrl = output.toDataURL("image/jpeg", 0.95)
    images.set(markup, dataUrl)
    return dataUrl
  }

  if (!input.imposition) {
    const widthPt = mmToPt(totalWidthMm)
    const heightPt = mmToPt(totalHeightMm)
    const orientation = widthPt > heightPt ? "landscape" : "portrait"
    const pdf = new jsPDF({ orientation, unit: "pt", format: [widthPt, heightPt], compress: true })
    for (const [index, markup] of input.markups.entries()) {
      if (index > 0) pdf.addPage([widthPt, heightPt], orientation)
      pdf.addImage(await imageFor(markup), "JPEG", 0, 0, widthPt, heightPt, undefined, "FAST")
    }
    return { blob: pdf.output("blob"), pages: input.markups.length }
  }

  const layout = input.imposition
  const sheetWidthPt = mmToPt(layout.sheetWidthMm)
  const sheetHeightPt = mmToPt(layout.sheetHeightMm)
  const orientation = sheetWidthPt > sheetHeightPt ? "landscape" : "portrait"
  const pdf = new jsPDF({ orientation, unit: "pt", format: [sheetWidthPt, sheetHeightPt], compress: true })
  let pages = 0
  for (let start = 0; start < input.markups.length; start += layout.perSheet) {
    if (pages > 0) pdf.addPage([sheetWidthPt, sheetHeightPt], orientation)
    pages += 1
    const pageMarkups = input.markups.slice(start, start + layout.perSheet)
    for (const [index, markup] of pageMarkups.entries()) {
      const col = index % layout.cols
      const row = Math.floor(index / layout.cols)
      pdf.addImage(
        await imageFor(markup),
        "JPEG",
        mmToPt(layout.originXMm + col * layout.cellWidthMm),
        mmToPt(layout.originYMm + row * layout.cellHeightMm),
        mmToPt(layout.cellWidthMm),
        mmToPt(layout.cellHeightMm),
        undefined,
        "FAST"
      )
    }
    drawCropMarks(pdf, layout)
  }
  return { blob: pdf.output("blob"), pages }
}

// Marcas de corte na margem da folha, alinhadas a cada linha de corte entre os cartazes.
function drawCropMarks(pdf: { setDrawColor: (c: number) => unknown; setLineWidth: (w: number) => unknown; line: (x1: number, y1: number, x2: number, y2: number) => unknown }, layout: Imposition) {
  pdf.setDrawColor(0)
  pdf.setLineWidth(0.3)
  const left = layout.originXMm
  const top = layout.originYMm
  const right = left + layout.cols * layout.cellWidthMm
  const bottom = top + layout.rows * layout.cellHeightMm
  for (let col = 0; col <= layout.cols; col += 1) {
    const x = mmToPt(left + col * layout.cellWidthMm)
    pdf.line(x, mmToPt(top - CROP_GAP_MM - CROP_MARK_MM), x, mmToPt(top - CROP_GAP_MM))
    pdf.line(x, mmToPt(bottom + CROP_GAP_MM), x, mmToPt(bottom + CROP_GAP_MM + CROP_MARK_MM))
  }
  for (let row = 0; row <= layout.rows; row += 1) {
    const y = mmToPt(top + row * layout.cellHeightMm)
    pdf.line(mmToPt(left - CROP_GAP_MM - CROP_MARK_MM), y, mmToPt(left - CROP_GAP_MM), y)
    pdf.line(mmToPt(right + CROP_GAP_MM), y, mmToPt(right + CROP_GAP_MM + CROP_MARK_MM), y)
  }
}
