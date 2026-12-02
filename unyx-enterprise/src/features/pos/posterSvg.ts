// Desenho do cartaz em SVG (textos, preço, elementos) e rasterização para PNG/PDF.

import {
  type PosterFieldKey,
  type PosterFields,
  type PosterFieldStyle,
  type PosterStyles,
  type EditorElementId,
  isPosterFieldKey,
} from "./posterModel"
import type { PosterDocumentSettings, PosterGeometry } from "@/features/pos/posterEditorCore"
import { customElementSvg, type PosterCustomElement } from "@/features/pos/posterEditorElements"
import { centsRuns } from "@/features/pos/posterPrice"
import { measureTextWidth } from "@/features/pos/textMetrics"

export function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function textLayout(value: string, style: PosterFieldStyle, canvasWidth: number) {
  const anchorAvailableWidth =
    style.textAlign === "start"
      ? ((100 - style.x) / 100) * canvasWidth - 12
      : style.textAlign === "end"
        ? (style.x / 100) * canvasWidth - 12
        : (Math.min(style.x, 100 - style.x) / 100) * canvasWidth * 2 - 20
  const maximumWidth = Math.max(
    canvasWidth * 0.08,
    Math.min((style.maxWidth / 100) * canvasWidth, anchorAvailableWidth)
  )
  const words = value.replace(/\r/g, "").split(/(\s+|\n)/).filter(Boolean)
  const longestWordWidth = words.reduce(
    (maximum, word) =>
      Math.max(maximum, measureTextWidth(word.trim(), style.fontSize, style)),
    0
  )
  const scale = longestWordWidth > maximumWidth ? maximumWidth / longestWordWidth : 1
  const fontSize = Math.max(8, style.fontSize * scale)
  const lines: string[] = []
  let currentLine = ""

  for (const token of words) {
    if (token === "\n" || token.includes("\n")) {
      if (currentLine.trim()) lines.push(currentLine.trim())
      currentLine = ""
      continue
    }
    const candidate = `${currentLine}${token}`.trim()
    if (
      currentLine &&
      measureTextWidth(candidate, fontSize, style) > maximumWidth
    ) {
      lines.push(currentLine.trim())
      currentLine = token.trimStart()
    } else {
      currentLine += token
    }
  }
  if (currentLine.trim()) lines.push(currentLine.trim())
  if (lines.length === 0) lines.push("")

  const lineHeight = fontSize * style.lineHeight
  const width = Math.min(
    maximumWidth,
    lines.reduce(
      (maximum, line) =>
        Math.max(maximum, measureTextWidth(line, fontSize, style)),
      0
    )
  )

  return {
    fontSize,
    lines,
    lineHeight,
    width,
    height: Math.max(fontSize * 1.35, lineHeight * lines.length),
  }
}

// Maior tamanho de fonte (até o do estilo) em que o texto cabe em `maxLines` linhas.
// Usado na importação em lote: nomes longos ("MANDIOCA DESCASCADA 1KG") encolhem em vez de
// virar três linhas gigantes.
export function fitFontSize(value: string, style: PosterFieldStyle, canvasWidth: number, maxLines: number) {
  let fontSize = style.fontSize
  const minimum = style.fontSize * 0.45
  while (fontSize > minimum) {
    const layout = textLayout(value, { ...style, fontSize }, canvasWidth)
    if (layout.lines.length <= maxLines && layout.fontSize >= fontSize - 0.01) return fontSize
    fontSize = Math.round(fontSize * 0.94 * 10) / 10
  }
  return Math.max(minimum, fontSize)
}

// Em texto alinhado à esquerda/direita o âncora fica na borda do texto, não no centro:
// a caixa de seleção precisa ser deslocada meia largura para acompanhar o texto desenhado.
export function anchorShiftPct(style: PosterFieldStyle, layoutWidth: number, canvasWidth: number) {
  const half = (layoutWidth / canvasWidth) * 50
  if (style.textAlign === "start") return half
  if (style.textAlign === "end") return -half
  return 0
}

// Risco do texto (preço antigo). Desenhado como linha, não text-decoration: sai igual no
// editor, no PNG e no PDF. No "DE R$ 12,00" o "DE" fica sem risco, só o valor é riscado.
export function strikeSegments(
  field: PosterFieldKey,
  lines: string[],
  style: PosterFieldStyle,
  fontSize: number,
  x: number,
  firstLineY: number,
  lineHeight: number
) {
  if (!style.strike) return []
  const metrics = { ...style, fontSize }
  const thickness = Math.max(1.5, fontSize * 0.08)
  return lines.flatMap((line, index) => {
    const prefix = field === "preco_de" && index === 0 ? (/^DE\s+/i.exec(line)?.[0] ?? "") : ""
    const lineWidth = measureTextWidth(line, fontSize, metrics)
    if (!lineWidth) return []
    const left =
      style.textAlign === "start" ? x : style.textAlign === "end" ? x - lineWidth : x - lineWidth / 2
    const x1 = left + (prefix ? measureTextWidth(prefix, fontSize, metrics) : 0) - fontSize * 0.04
    const x2 = left + lineWidth + fontSize * 0.04
    const y = firstLineY + index * lineHeight + fontSize * 0.02
    return [{ x1, x2, y, thickness }]
  })
}

export function svgText(
  field: PosterFieldKey,
  value: string,
  style: PosterFieldStyle,
  width: number,
  height: number
) {
  if (!style.visible || !value) return ""

  const x = (style.x / 100) * width
  const y = (style.y / 100) * height
  const layout = textLayout(value, style, width)
  const firstLineY = y - ((layout.lines.length - 1) * layout.lineHeight) / 2
  const stroke =
    style.stroke !== "none" && style.strokeWidth > 0
      ? ` paint-order="stroke fill" stroke="${xmlEscape(style.stroke)}" stroke-width="${
          style.strokeWidth
        }" stroke-linejoin="round"`
      : ""

  // Centavos: vírgula com metade do tamanho, apoiada na linha de base dos algarismos.
  const runs =
    field === "preco_centavos" && layout.lines.length === 1
      ? centsRuns(layout.lines[0], style, layout.fontSize, x, firstLineY)
      : null
  const tspans = runs
    ? runs
        .map(
          (run) =>
            `<tspan x="${run.x}" y="${run.y}" text-anchor="start" font-size="${run.fontSize}">${xmlEscape(
              run.text
            )}</tspan>`
        )
        .join("")
    : layout.lines
        .map(
          (line, index) =>
            `<tspan x="${x}" y="${firstLineY + index * layout.lineHeight}">${xmlEscape(
              line
            )}</tspan>`
        )
        .join("")
  const shared = `text-anchor="${style.textAlign}" dominant-baseline="middle" font-family="${xmlEscape(
    style.fontFamily
  )}" font-size="${layout.fontSize}" font-weight="${style.fontWeight}" font-style="${
    style.fontStyle
  }" letter-spacing="${style.letterSpacing}"`
  const shadow =
    style.shadowBlur > 0 || style.shadowX !== 0 || style.shadowY !== 0
      ? `<text ${shared} fill="${xmlEscape(style.shadowColor)}" opacity="0.65" transform="translate(${
          style.shadowX
        } ${style.shadowY})" filter="url(#shadow-${field})">${tspans}</text>`
      : ""

  const strikes = strikeSegments(field, layout.lines, style, layout.fontSize, x, firstLineY, layout.lineHeight)
    .map(
      (line) =>
        `<line x1="${line.x1}" y1="${line.y}" x2="${line.x2}" y2="${line.y}" stroke="${xmlEscape(
          style.color
        )}" stroke-width="${line.thickness}" stroke-linecap="round"/>`
    )
    .join("")

  return `<g transform="rotate(${style.rotation} ${x} ${y})" opacity="${style.opacity}">${shadow}<text ${shared} fill="${xmlEscape(style.color)}"${stroke}>${tspans}</text>${strikes}</g>`
}

export function buildPosterSvg(
  templateDataUrl: string,
  fields: PosterFields,
  styles: PosterStyles,
  customElements: PosterCustomElement[],
  layerOrder: EditorElementId[],
  geometry: PosterGeometry,
  settings: PosterDocumentSettings
) {
  const width = geometry.logicalWidth
  const height = geometry.logicalHeight
  const preserveAspectRatio =
    settings.backgroundFit === "stretch"
      ? "none"
      : settings.backgroundFit === "contain"
        ? "xMidYMid meet"
        : "xMidYMid slice"
  const backgroundScale = settings.backgroundScale ?? 1
  const backgroundWidth = width * backgroundScale
  const backgroundHeight = height * backgroundScale
  const backgroundX = (width - backgroundWidth) / 2 + ((settings.backgroundOffsetX ?? 0) / 100) * width
  const backgroundY = (height - backgroundHeight) / 2 + ((settings.backgroundOffsetY ?? 0) / 100) * height
  const template = `<image href="${xmlEscape(
    templateDataUrl
  )}" x="${backgroundX}" y="${backgroundY}" width="${backgroundWidth}" height="${backgroundHeight}" preserveAspectRatio="${preserveAspectRatio}" opacity="${settings.backgroundOpacity ?? 1}" filter="url(#background-controls)"/>`
  const filters = layerOrder
    .filter(isPosterFieldKey)
    .filter((key) => {
      const style = styles[key]
      return style.shadowBlur > 0 || style.shadowX !== 0 || style.shadowY !== 0
    })
    .map(
      (key) =>
        `<filter id="shadow-${key}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${
          styles[key].shadowBlur
        }"/></filter>`
    )
    .join("")
  const elementsSvg = layerOrder
    .map((id) => {
      if (isPosterFieldKey(id)) return svgText(id, fields[id], styles[id], width, height)
      const customElement = customElements.find((element) => element.id === id)
      return customElement ? customElementSvg(customElement, width, height) : ""
    })
    .join("\n")
  const cropLength = Math.max(1, geometry.mmToLogical * Math.min(2.5, settings.bleedMm))
  const cropMarks = settings.includeCropMarks
    ? [
        [geometry.trimX - cropLength, geometry.trimY, geometry.trimX, geometry.trimY],
        [geometry.trimX, geometry.trimY - cropLength, geometry.trimX, geometry.trimY],
        [geometry.trimX + geometry.trimWidth, geometry.trimY, geometry.trimX + geometry.trimWidth + cropLength, geometry.trimY],
        [geometry.trimX + geometry.trimWidth, geometry.trimY - cropLength, geometry.trimX + geometry.trimWidth, geometry.trimY],
        [geometry.trimX - cropLength, geometry.trimY + geometry.trimHeight, geometry.trimX, geometry.trimY + geometry.trimHeight],
        [geometry.trimX, geometry.trimY + geometry.trimHeight, geometry.trimX, geometry.trimY + geometry.trimHeight + cropLength],
        [geometry.trimX + geometry.trimWidth, geometry.trimY + geometry.trimHeight, geometry.trimX + geometry.trimWidth + cropLength, geometry.trimY + geometry.trimHeight],
        [geometry.trimX + geometry.trimWidth, geometry.trimY + geometry.trimHeight, geometry.trimX + geometry.trimWidth, geometry.trimY + geometry.trimHeight + cropLength],
      ]
        .map(
          ([x1, y1, x2, y2]) =>
            `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111827" stroke-width="1"/>`
        )
        .join("")
    : ""

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<defs>
${filters}
<filter id="background-controls" color-interpolation-filters="sRGB">
  <feComponentTransfer result="contrast">
    <feFuncR type="linear" slope="${settings.backgroundContrast ?? 1}" intercept="${0.5 - 0.5 * (settings.backgroundContrast ?? 1)}"/>
    <feFuncG type="linear" slope="${settings.backgroundContrast ?? 1}" intercept="${0.5 - 0.5 * (settings.backgroundContrast ?? 1)}"/>
    <feFuncB type="linear" slope="${settings.backgroundContrast ?? 1}" intercept="${0.5 - 0.5 * (settings.backgroundContrast ?? 1)}"/>
  </feComponentTransfer>
  <feComponentTransfer in="contrast">
    <feFuncR type="linear" slope="${settings.backgroundBrightness ?? 1}"/>
    <feFuncG type="linear" slope="${settings.backgroundBrightness ?? 1}"/>
    <feFuncB type="linear" slope="${settings.backgroundBrightness ?? 1}"/>
  </feComponentTransfer>
</filter>
</defs>
${template}
${elementsSvg}
${cropMarks}
</svg>`
}


export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function imageFromUrl(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Falha ao rasterizar o cartaz."))
    image.src = url
  })
}

export async function rasterizeSvg(svgMarkup: string, width: number, height: number) {
  const url = URL.createObjectURL(new Blob([svgMarkup], { type: "image/svg+xml" }))
  try {
    const image = await imageFromUrl(url)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas indisponível para exportação.")
    context.fillStyle = "#ffffff"
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}
