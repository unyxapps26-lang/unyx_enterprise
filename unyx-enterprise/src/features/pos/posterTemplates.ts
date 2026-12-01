// Leitura de templates: arquivos importados e biblioteca pública (public/templates/cartazes).

import { toast } from "sonner"
import {
  type PosterTemplate,
  type PosterTemplateManifestItem,
  type PosterTemplateManifest,
  DEFAULT_CANVAS,
} from "./posterModel"
import { imageFromUrl } from "./posterSvg"
import { downscaledSize, MAX_TEMPLATE_FILE_BYTES } from "@/features/pos/posterAssets"

export function readDimension(rawValue: string | null) {
  if (!rawValue) return null
  const value = Number.parseFloat(rawValue)
  return Number.isFinite(value) && value > 0 ? value : null
}

export function readSvgSize(markup: string) {
  const document = new DOMParser().parseFromString(markup, "image/svg+xml")
  if (document.querySelector("parsererror")) {
    throw new Error("SVG inválido.")
  }

  const svg = document.documentElement
  if (svg.localName !== "svg") {
    throw new Error("Arquivo sem raiz SVG.")
  }

  const viewBox = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)

  if (
    viewBox?.length === 4 &&
    Number.isFinite(viewBox[2]) &&
    Number.isFinite(viewBox[3]) &&
    viewBox[2] > 0 &&
    viewBox[3] > 0
  ) {
    return {
      width: viewBox[2],
      height: viewBox[3],
    }
  }

  const width = readDimension(svg.getAttribute("width"))
  const height = readDimension(svg.getAttribute("height"))
  return width && height ? { width, height } : DEFAULT_CANVAS
}

export function readFileDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error(`Falha ao ler ${file.name}.`))
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error(`Falha ao preparar ${file.name}.`))
        return
      }
      resolve(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function readImageSize(dataUrl: string, fileName: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error(`Imagem ${fileName} sem dimensões válidas.`))
        return
      }
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => reject(new Error(`Falha ao abrir ${fileName}.`))
    image.src = dataUrl
  })
}

export function cleanTemplateName(fileName: string) {
  return fileName.replace(/\.(svg|png|jpe?g|webp)$/i, "").replace(/[_-]+/g, " ").trim()
}

export function uploadTemplateId(fileName: string) {
  return `upload:${fileName.trim().toLocaleLowerCase()}`
}

// Imagens enormes (foto de celular, arte em 8K) pesam no salvamento sem melhorar a impressão.
export async function downscaleRaster(dataUrl: string, size: { width: number; height: number }, mime: string) {
  const target = downscaledSize(size.width, size.height)
  if (!target.scaled) return { dataUrl, ...size }
  const image = await imageFromUrl(dataUrl)
  const canvas = document.createElement("canvas")
  canvas.width = target.width
  canvas.height = target.height
  const context = canvas.getContext("2d")
  if (!context) return { dataUrl, ...size }
  context.imageSmoothingQuality = "high"
  context.drawImage(image, 0, 0, target.width, target.height)
  const type = mime === "image/png" ? "image/png" : "image/jpeg"
  return { dataUrl: canvas.toDataURL(type, 0.92), width: target.width, height: target.height }
}

export async function templateFromFile(file: File): Promise<PosterTemplate> {
  const normalizedName = file.name.trim().toLocaleLowerCase()
  const isSvg = normalizedName.endsWith(".svg")
  const isRaster = /\.(png|jpe?g|webp)$/.test(normalizedName)
  if (!isSvg && !isRaster) {
    throw new Error(`Formato de ${file.name} não suportado. Use PNG, JPG, WebP ou SVG.`)
  }
  if (file.size > MAX_TEMPLATE_FILE_BYTES) {
    throw new Error(`${file.name} tem mais de 25 MB. Salve a arte em JPG ou PNG menor e importe de novo.`)
  }

  const original = await readFileDataUrl(file)
  const read = isSvg
    ? { dataUrl: original, ...readSvgSize(await file.text()) }
    : await downscaleRaster(original, await readImageSize(original, file.name), file.type)
  const { dataUrl, ...size } = read

  return {
    id: uploadTemplateId(file.name),
    name: cleanTemplateName(file.name) || "Template",
    dataUrl,
    ...size,
  }
}

export function publicTemplateUrl(fileName: string) {
  const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, "")
  return `${baseUrl}/templates/cartazes/${encodeURIComponent(fileName)}`
}

export function publicTemplateId(fileName: string) {
  return `public:${fileName.trim().toLocaleLowerCase()}`
}

export function readManifestItems(value: unknown): PosterTemplateManifestItem[] {
  const manifest = value as PosterTemplateManifest
  if (!Array.isArray(manifest.templates)) return []

  return manifest.templates.filter(
    (template): template is PosterTemplateManifestItem =>
      typeof template?.file === "string" &&
      /\.(svg|png|jpe?g|webp)$/i.test(template.file.trim())
  )
}

export async function templateFromManifest(item: PosterTemplateManifestItem): Promise<PosterTemplate> {
  const response = await fetch(publicTemplateUrl(item.file))
  if (!response.ok) {
    throw new Error(`Template ${item.file} não encontrado.`)
  }

  const blob = await response.blob()
  const loaded = await templateFromFile(
    new File([blob], item.file, { type: blob.type || undefined })
  )

  return {
    ...loaded,
    id: publicTemplateId(item.file),
    name: item.name?.trim() || cleanTemplateName(item.file) || "Template",
  }
}

export async function loadPublicTemplates() {
  const response = await fetch(publicTemplateUrl("manifest.json"))
  if (!response.ok) return []

  const items = readManifestItems(await response.json())
  if (items.length === 0) return []

  const results = await Promise.allSettled(items.map(templateFromManifest))
  const loaded = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : []
  )

  for (const result of results) {
    if (result.status === "rejected") {
      toast.error(result.reason instanceof Error ? result.reason.message : "Falha no template.")
    }
  }

  return loaded
}

export function fileSegment(value: string) {
  const cleanValue = value
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[\\/:*?"<>|]+/g, "")
    .slice(0, 80)

  return cleanValue || "cartaz"
}
