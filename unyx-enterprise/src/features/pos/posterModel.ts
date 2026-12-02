// Modelo do editor de cartazes: tipos, campos, estilos padrão e presets dos templates,
// e o formato do espaço de trabalho salvo (rascunho, versões, fila).

import type { AutoLayoutPreset } from "@/features/pos/posterAutoLayout"
import {
  DEFAULT_DOCUMENT_SETTINGS,
  documentGeometry,
  type PosterDocumentSettings,
} from "@/features/pos/posterEditorCore"
import type { PosterCustomElement } from "@/features/pos/posterEditorElements"
import { centsDisplay, linkedCentsStyle, reducedCentsSize } from "@/features/pos/posterPrice"
import { measureTextWidth } from "@/features/pos/textMetrics"

export const FIELD_KEYS = [
  "produto",
  "descricao",
  "complemento",
  "preco_de",
  "preco_por",
  "preco_reais",
  "preco_centavos",
  "unidade",
  "validade",
  "observacao",
] as const

export type PosterFieldKey = (typeof FIELD_KEYS)[number]
export type EditorTab = "fields" | "style" | "document" | "layers" | "queue"
export type FontWeight = "400" | "700" | "900"
export type FontStyle = "normal" | "italic"
export type TextAlign = "start" | "middle" | "end"

export type PosterFields = Record<PosterFieldKey, string>

export type PosterFieldStyle = {
  x: number
  y: number
  fontSize: number
  fontFamily: string
  color: string
  fontWeight: FontWeight
  fontStyle: FontStyle
  textAlign: TextAlign
  letterSpacing: number
  lineHeight: number
  maxWidth: number
  stroke: string
  strokeWidth: number
  shadowColor: string
  shadowBlur: number
  shadowX: number
  shadowY: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  /** Risco horizontal sobre o texto (ex.: preço antigo "DE R$ 12,00"). */
  strike: boolean
}

export type PosterStyles = Record<PosterFieldKey, PosterFieldStyle>
export type EditorElementId = string

export type ElementBounds = {
  id: EditorElementId
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  locked: boolean
}

// Cantos redimensionam proporcionalmente; "e"/"w" mudam só a largura (quebra de linha).
export type ResizeCorner = "nw" | "ne" | "se" | "sw" | "e" | "w"
export type TransformMode = "move" | "rotate" | ResizeCorner

export type TransformSession = {
  mode: TransformMode
  startX: number
  startY: number
  primaryId: EditorElementId
  initial: Record<EditorElementId, ElementBounds>
  fieldStyles: Partial<Record<PosterFieldKey, PosterFieldStyle>>
  startAngle: number
}

export type SmartGuides = { x?: number; y?: number }

export type PosterTemplate = {
  id: string
  name: string
  dataUrl: string
  width: number
  height: number
}

export type PosterTemplateManifestItem = {
  file: string
  name?: string
}

export type PosterTemplateManifest = {
  templates?: PosterTemplateManifestItem[]
}

export const EXPECTED_TEMPLATE_NAMES = [
  "Aproveite Agora",
  "Proximo Vencimento",
  "Super Dia",
  "Super Oferta",
]

export const DEFAULT_CANVAS = {
  width: 800,
  height: 1100,
}

export const DEFAULT_FIELDS: PosterFields = {
  produto: "ARROZ TIPO 1",
  descricao: "PACOTE 5KG",
  // Vazio por padrão: cartazes antigos e novos só mostram o complemento quando preenchido.
  complemento: "",
  // Preço antigo: vazio = cartaz comum; preenchido = "DE R$ 12,00 POR" acima do preço.
  preco_de: "",
  preco_por: "POR",
  preco_reais: "24",
  preco_centavos: "99",
  unidade: "UNID",
  validade: "OFERTA VÁLIDA ATÉ 25/05",
  observacao: "ENQUANTO DURAREM OS ESTOQUES",
}

export const FIELD_META: Record<PosterFieldKey, { label: string; hint: string }> = {
  produto: { label: "Produto", hint: "Nome do produto" },
  descricao: { label: "Descrição", hint: "Ex: PACOTE 5KG" },
  complemento: { label: "Complemento", hint: "Ex: LEVE 3 PAGUE 2" },
  preco_de: { label: "Preço DE", hint: "Ex: 12,00" },
  preco_por: { label: "Texto POR", hint: "Ex: POR" },
  preco_reais: { label: "R$ inteiro", hint: "Ex: 24" },
  preco_centavos: { label: "Centavos", hint: "Ex: 99" },
  unidade: { label: "Unidade", hint: "Ex: UNID / KG" },
  validade: { label: "Validade", hint: "Período da oferta" },
  observacao: { label: "Observação", hint: "Rodapé" },
}

export const FONT_OPTIONS = [
  "Arial Black",
  "Arial",
  "Verdana",
  "Georgia",
  "Impact",
] as const

export const BRAND_COLORS = [
  "#FFFFFF",
  "#111827",
  "#FFE000",
  "#EF4444",
  "#16A34A",
  "#2563EB",
  "#7C3AED",
  "#F97316",
]

export const COMMON_TEXT_STYLE = {
  fontFamily: "Arial Black",
  fontStyle: "normal" as FontStyle,
  textAlign: "middle" as TextAlign,
  letterSpacing: 0,
  lineHeight: 1.1,
  maxWidth: 90,
  shadowColor: "#000000",
  shadowBlur: 0,
  shadowX: 0,
  shadowY: 0,
  rotation: 0,
  opacity: 1,
  locked: false,
  strike: false,
}

// Cor padrão de todo texto e elemento novo no cartaz: preto, sem contorno.
export const POSTER_INK = "#000000"

export const DEFAULT_STYLES: PosterStyles = {
  produto: {
    ...COMMON_TEXT_STYLE,
    x: 50,
    y: 36,
    fontSize: 54,
    color: POSTER_INK,
    fontWeight: "900",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  descricao: {
    ...COMMON_TEXT_STYLE,
    x: 50,
    y: 45,
    fontSize: 30,
    color: POSTER_INK,
    fontWeight: "700",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  complemento: {
    ...COMMON_TEXT_STYLE,
    x: 50,
    y: 50,
    fontSize: 26,
    color: POSTER_INK,
    fontWeight: "700",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  // Posição de fato vem de dePorFromPrice: logo acima dos algarismos do preço de cada layout.
  preco_de: {
    ...COMMON_TEXT_STYLE,
    x: 62,
    y: 57,
    fontSize: 26,
    color: POSTER_INK,
    fontWeight: "700",
    textAlign: "end",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
    strike: true,
  },
  preco_por: {
    ...COMMON_TEXT_STYLE,
    x: 64,
    y: 57,
    fontSize: 26,
    color: POSTER_INK,
    fontWeight: "900",
    textAlign: "start",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  preco_reais: {
    ...COMMON_TEXT_STYLE,
    x: 36,
    y: 63,
    fontSize: 120,
    color: POSTER_INK,
    fontWeight: "900",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  preco_centavos: {
    ...COMMON_TEXT_STYLE,
    x: 70,
    y: 55,
    fontSize: 54,
    color: POSTER_INK,
    fontWeight: "900",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  unidade: {
    ...COMMON_TEXT_STYLE,
    x: 70,
    y: 65,
    fontSize: 26,
    color: POSTER_INK,
    fontWeight: "700",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  validade: {
    ...COMMON_TEXT_STYLE,
    x: 50,
    y: 79,
    fontSize: 22,
    color: POSTER_INK,
    fontWeight: "700",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
  observacao: {
    ...COMMON_TEXT_STYLE,
    x: 50,
    y: 87,
    fontSize: 16,
    color: POSTER_INK,
    fontWeight: "400",
    stroke: "none",
    strokeWidth: 0,
    visible: true,
  },
}

// Layout inicial de cada template da biblioteca: cada arte tem o cabeçalho e a pincelada em
// lugares diferentes, então cada um recebe posições, tamanhos e cores próprios.
// Templates importados (e qualquer outro) usam DEFAULT_STYLES.
export const PRICE_ON_BRUSH = {
  preco_reais: { fontSize: 330, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  preco_centavos: { fontSize: 130, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  unidade: { fontSize: 46, color: POSTER_INK, stroke: "none", strokeWidth: 0, fontWeight: "900" as FontWeight },
}

export const TEXT_ON_WHITE = {
  produto: { fontSize: 84, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  descricao: { fontSize: 42, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  complemento: { fontSize: 32, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  validade: { fontSize: 30, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
  observacao: { fontSize: 20, color: POSTER_INK, stroke: "none", strokeWidth: 0 },
}

export type StylePreset = Partial<Record<PosterFieldKey, Partial<PosterFieldStyle>>>

export function layoutPreset(
  rows: { produto: number; descricao: number; complemento: number; validade: number; observacao: number },
  price: { reaisX: number; reaisY: number; centsX: number; centsY: number; unitY: number }
): StylePreset {
  return {
    produto: { ...TEXT_ON_WHITE.produto, x: 50, y: rows.produto },
    descricao: { ...TEXT_ON_WHITE.descricao, x: 50, y: rows.descricao },
    complemento: { ...TEXT_ON_WHITE.complemento, x: 50, y: rows.complemento },
    validade: { ...TEXT_ON_WHITE.validade, x: 50, y: rows.validade },
    observacao: { ...TEXT_ON_WHITE.observacao, x: 50, y: rows.observacao },
    preco_reais: { ...PRICE_ON_BRUSH.preco_reais, x: price.reaisX, y: price.reaisY },
    preco_centavos: { ...PRICE_ON_BRUSH.preco_centavos, x: price.centsX, y: price.centsY },
    unidade: { ...PRICE_ON_BRUSH.unidade, x: price.centsX, y: price.unitY },
  }
}

export const TEMPLATE_STYLE_PRESETS: Record<string, StylePreset> = {
  "public:aproveite-agora.png": layoutPreset(
    { produto: 33, descricao: 40, complemento: 44.5, validade: 49, observacao: 96.5 },
    { reaisX: 38, reaisY: 77, centsX: 67, centsY: 70, unitY: 83 }
  ),
  "public:proximo-vencimento.png": layoutPreset(
    { produto: 33, descricao: 40, complemento: 44, validade: 48, observacao: 95.5 },
    { reaisX: 38, reaisY: 74, centsX: 67, centsY: 68, unitY: 81 },
  ),
  "public:super-oferta.png": layoutPreset(
    { produto: 28, descricao: 36, complemento: 40.5, validade: 45, observacao: 86.5 },
    { reaisX: 38, reaisY: 72, centsX: 67, centsY: 66, unitY: 79 }
  ),
  // Super Dia não tem pincelada: o preço fica direto sobre o fundo branco.
  "public:super-dia.png": layoutPreset(
    { produto: 37, descricao: 44, complemento: 49, validade: 84, observacao: 94 },
    { reaisX: 38, reaisY: 66, centsX: 67, centsY: 60, unitY: 73 }
  ),
}

// Limites da posição (em % do cartaz): permite arrastar elementos para fora da folha.
export const POSITION_MIN = -50
export const POSITION_MAX = 150

// Converte o layout detectado na imagem do template em um preset de estilos.
export function autoLayoutPreset(auto: AutoLayoutPreset): StylePreset {
  const price = auto.preco_reais
  // A leitura da arte só dá posição e tamanho: a cor é sempre a padrão (preto).
  const ink = { color: POSTER_INK, stroke: "none", strokeWidth: 0 }
  return {
    produto: { ...auto.produto, fontWeight: "900", ...ink },
    descricao: { ...auto.descricao, ...ink },
    // A leitura da arte não acha o complemento: fica logo abaixo da descrição, um pouco menor.
    complemento: {
      ...auto.descricao,
      ...ink,
      fontSize: Math.round(auto.descricao.fontSize * 0.8),
      y: auto.descricao.y + (Math.min(auto.validade.y, auto.descricao.y + 10) - auto.descricao.y) / 2,
    },
    preco_reais: { ...price, fontWeight: "900", ...ink },
    preco_centavos: { ...ink },
    unidade: {
      fontSize: Math.min(60, Math.max(28, Math.round(price.fontSize * 0.12))),
      ...ink,
      fontWeight: "900",
    },
    validade: { ...auto.validade, ...ink },
    observacao: { ...auto.observacao, ...ink },
  }
}

export function cloneStyles(templateId?: string, auto?: AutoLayoutPreset | null): PosterStyles {
  const preset = auto
    ? autoLayoutPreset(auto)
    : templateId
      ? TEMPLATE_STYLE_PRESETS[templateId]
      : undefined
  const styles = FIELD_KEYS.reduce((next, key) => {
    next[key] = { ...DEFAULT_STYLES[key], ...preset?.[key] }
    return next
  }, {} as PosterStyles)
  // Centavos nascem a 50%, ao lado do "R$ inteiro"; depois podem ser movidos livremente.
  const geometry = documentGeometry(DEFAULT_DOCUMENT_SETTINGS)
  if (auto) {
    // Centraliza o grupo "inteiro + centavos" na pincelada, não só o inteiro.
    const reais = styles.preco_reais
    const centsFont = Math.max(8, reais.fontSize * 0.5)
    const reaisWidth = Math.min(
      measureTextWidth(DEFAULT_FIELDS.preco_reais, reais.fontSize, reais),
      (reais.maxWidth / 100) * geometry.logicalWidth
    )
    const centsWidth = measureTextWidth(DEFAULT_FIELDS.preco_centavos, centsFont, reais)
    const gap = reais.fontSize * 0.012
    const shiftPct = ((reaisWidth + gap + centsWidth) / 2 - reaisWidth / 2) / geometry.logicalWidth * 100
    styles.preco_reais = { ...reais, x: auto.priceCenterX - shiftPct }
  }
  const placed = linkedCentsStyle(
    styles.preco_reais,
    DEFAULT_FIELDS.preco_reais,
    geometry.logicalWidth,
    geometry.logicalHeight,
    true
  )
  styles.preco_centavos = { ...styles.preco_centavos, ...placed, color: styles.preco_centavos.color }
  if (auto) {
    // Unidade logo abaixo dos centavos.
    const cents = styles.preco_centavos
    const below = (cents.fontSize * 0.9 / geometry.logicalHeight) * 100
    const centsHalfWidth =
      measureTextWidth(DEFAULT_FIELDS.preco_centavos, cents.fontSize, cents) / 2
    styles.unidade = {
      ...styles.unidade,
      x: cents.x + (centsHalfWidth / geometry.logicalWidth) * 100,
      y: Math.min(98, styles.preco_centavos.y + below),
    }
  }
  return { ...styles, ...dePorFromPrice(styles.preco_reais) }
}

// "DE R$ 12,00" e "POR" na mesma linha, logo acima dos algarismos do preço: o DE termina um
// pouco depois do meio do cartaz e o POR começa logo em seguida. Tamanho proporcional ao preço.
export function dePorFromPrice(reais: PosterFieldStyle): Pick<PosterStyles, "preco_de" | "preco_por"> {
  const logicalHeight = documentGeometry(DEFAULT_DOCUMENT_SETTINGS, DEFAULT_CANVAS.width).logicalHeight
  const digitsTop = reais.y - ((reais.fontSize * 0.42) / logicalHeight) * 100
  const fontSize = Math.max(26, Math.round(reais.fontSize * 0.15))
  const y = Math.round((digitsTop - ((fontSize * 1.0) / logicalHeight) * 100) * 100) / 100
  return {
    preco_de: { ...DEFAULT_STYLES.preco_de, fontSize, y },
    preco_por: { ...DEFAULT_STYLES.preco_por, fontSize, y },
  }
}

// Campos travados na aba Camadas mantêm o estilo atual quando o layout é refeito.
export function keepLockedStyles(fresh: PosterStyles, previous: PosterStyles | undefined): PosterStyles {
  if (!previous) return fresh
  return FIELD_KEYS.reduce((next, field) => {
    next[field] = previous[field]?.locked ? previous[field] : fresh[field]
    return next
  }, {} as PosterStyles)
}

// A aba Camadas lista a ordem salva; garante que todo campo e elemento adicionado apareça nela
// e que nenhum id que não existe mais fique sobrando (versões antigas ou incompletas).
export function normalizeLayerOrders(
  orders: Record<string, EditorElementId[]> | undefined,
  customElements: Record<string, PosterCustomElement[]> | undefined
): Record<string, EditorElementId[]> {
  const templateIds = new Set([...Object.keys(orders ?? {}), ...Object.keys(customElements ?? {})])
  return Object.fromEntries(
    [...templateIds].map((templateId) => {
      const valid = new Set<EditorElementId>([
        ...FIELD_KEYS,
        ...(customElements?.[templateId] ?? []).map((element) => element.id),
      ])
      const kept = [...new Set(orders?.[templateId] ?? [])].filter((id) => valid.has(id))
      const missing = [...valid].filter((id) => !kept.includes(id))
      return [templateId, [...kept, ...missing]]
    })
  )
}

// Layout salvo antes do Complemento existir: ele nasce logo abaixo da Descrição desse layout,
// com o mesmo estilo e 80% do tamanho (a posição padrão cairia sobre a validade).
export function complementoFromDescricao(descricao: PosterFieldStyle): PosterFieldStyle {
  const fontSize = Math.round(descricao.fontSize * 0.8)
  const logicalHeight = documentGeometry(DEFAULT_DOCUMENT_SETTINGS, DEFAULT_CANVAS.width).logicalHeight
  return {
    ...DEFAULT_STYLES.complemento,
    ...descricao,
    fontSize,
    y: Math.round((descricao.y + ((descricao.fontSize * 0.55 + fontSize * 0.55) / logicalHeight) * 100) * 100) / 100,
    visible: true,
    locked: false,
  }
}

export function normalizeStylesByTemplate(
  value: Record<string, PosterStyles> | undefined
): Record<string, PosterStyles> {
  if (!value) return {}
  return Object.fromEntries(
    Object.entries(value).map(([templateId, templateStyles]) => [
      templateId,
      FIELD_KEYS.reduce((next, field) => {
        const saved = templateStyles?.[field]
        if (!saved && field === "complemento" && templateStyles?.descricao) {
          next[field] = complementoFromDescricao({ ...DEFAULT_STYLES.descricao, ...templateStyles.descricao })
        } else if (!saved && (field === "preco_de" || field === "preco_por") && templateStyles?.preco_reais) {
          // Layout salvo antes do DE/POR: nasce acima do preço desse layout.
          next[field] = dePorFromPrice({ ...DEFAULT_STYLES.preco_reais, ...templateStyles.preco_reais })[field]
        } else {
          next[field] = { ...DEFAULT_STYLES[field], ...saved }
        }
        return next
      }, {} as PosterStyles),
    ])
  )
}

// Textos salvos antes de um campo existir (ex.: Complemento) chegam sem ele: vira vazio.
export function normalizeFields(fields: Partial<PosterFields> | undefined): PosterFields {
  return FIELD_KEYS.reduce((next, key) => {
    const value = fields?.[key]
    // "POR" é só o rótulo: textos antigos ganham o padrão (só aparece com Preço DE preenchido).
    next[key] = typeof value === "string" ? value : key === "preco_por" ? DEFAULT_FIELDS.preco_por : ""
    return next
  }, {} as PosterFields)
}

export function isPosterFieldKey(value: string): value is PosterFieldKey {
  return FIELD_KEYS.includes(value as PosterFieldKey)
}


export type PosterSnapshot = {
  fields: PosterFields
  stylesByTemplate: Record<string, PosterStyles>
  customElementsByTemplate: Record<string, PosterCustomElement[]>
  layerOrderByTemplate: Record<string, EditorElementId[]>
  documentSettings: PosterDocumentSettings
  activeTemplateId?: string | null
  uploadedTemplates?: PosterTemplate[]
}

// Cartaz guardado na fila (uma página no PDF). Guarda o estado completo do cartaz.
export type PosterQueueItem = {
  id: string
  templateId: string
  fields: PosterFields
  styles: PosterStyles
  customElements: PosterCustomElement[]
  layerOrder: EditorElementId[]
  priceCentsReduced: boolean
  createdAt: string
}

export type PosterWorkspaceSnapshot = PosterSnapshot & {
  queue?: PosterQueueItem[]
  activeTemplateId: string | null
  uploadedTemplates: Array<Omit<PosterTemplate, "dataUrl"> & { dataUrl: string }>
  quickColors?: string[]
  versions?: SavedPosterVersion[]
}

export type SavedPosterVersion = {
  id: string
  createdAt: string
  snapshot: PosterSnapshot
  name?: string
  // Miniatura em JPEG (data URL) para reconhecer a versão na lista.
  thumbnail?: string
}

export const MAX_SAVED_VERSIONS = 30
export const VERSION_THUMBNAIL_WIDTH = 160

export const POSTER_DRAFT_STORAGE_KEY = "unyx-poster-editor-draft-v2"
export const POSTER_VERSIONS_STORAGE_KEY = "unyx-poster-editor-versions-v2"
export const POSTER_QUICK_COLORS_STORAGE_KEY = "unyx-poster-editor-quick-colors-v1"
// Marca se o rascunho deste navegador tem alterações que ainda não chegaram à nuvem.
export const POSTER_SYNC_STORAGE_KEY = "unyx-poster-editor-sync-v1"
export const MAX_QUICK_COLORS = 24

export function readStoredValue<Value>(key: string): Value | null {
  try {
    const value = window.localStorage.getItem(key)
    return value ? (JSON.parse(value) as Value) : null
  } catch {
    return null
  }
}

// Arredonda para evitar valores como 78.95506290464955 vindos de redimensionamento/arraste.
export function roundTo(value: number, decimals = 1) {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

// Estilos/textos exibidos a partir dos salvos: com "Centavos a 50%" ligado, o tamanho dos
// centavos segue o R$ inteiro; os centavos aparecem com a vírgula na frente.
// Centavos travados na aba Camadas mantêm o tamanho salvo, mesmo com o "50%" ligado.
export function deriveStyles(base: PosterStyles, centsLinked: boolean): PosterStyles {
  return centsLinked && !base.preco_centavos.locked
    ? {
        ...base,
        preco_centavos: { ...base.preco_centavos, ...reducedCentsSize(base.preco_reais) },
      }
    : base
}

export function deriveFields(fields: PosterFields): PosterFields {
  const hasOldPrice = Boolean(fields.preco_de.trim())
  return {
    ...fields,
    preco_centavos: centsDisplay(fields.preco_centavos),
    preco_de: oldPriceDisplay(fields.preco_de),
    preco_por: hasOldPrice ? fields.preco_por : "",
  }
}

// Preço DE digitado como "12", "12,9", "R$ 12,00" ou já "DE R$ 12,00": vira "DE R$ 12,00".
export function oldPriceDisplay(value: string) {
  const clean = value.trim()
  if (!clean) return ""
  if (/^de\s/i.test(clean)) return clean.toLocaleUpperCase("pt-BR")
  let amount = clean.replace(/^r\$\s*/i, "").replace(/\.(\d{1,2})$/, ",$1")
  if (/^\d+$/.test(amount)) amount = `${amount},00`
  else if (/,\d$/.test(amount)) amount = `${amount}0`
  return `DE R$ ${amount}`
}

export function cloneSnapshot(snapshot: PosterSnapshot): PosterSnapshot {
  // Os templates importados (imagens em base64) nunca são alterados no lugar, só
  // substituídos; compartilhar a referência evita copiar megabytes a cada ponto de histórico.
  const { uploadedTemplates, ...rest } = snapshot
  return { ...structuredClone(rest), uploadedTemplates }
}

// Cartaz da fila salvo antes de um campo novo existir: completa textos, estilos e camadas.
export function normalizeQueueItem(item: PosterQueueItem): PosterQueueItem {
  const customElements = Array.isArray(item.customElements) ? item.customElements : []
  return {
    ...item,
    fields: normalizeFields(item.fields),
    styles: normalizeStylesByTemplate({ item: item.styles }).item,
    customElements,
    layerOrder: normalizeLayerOrders({ item: item.layerOrder ?? [] }, { item: customElements }).item,
  }
}
