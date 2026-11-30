// Lê os itens de um XML de NF-e (modelo 55) ou NFC-e (modelo 65).
// Sem DOMParser: o layout da nota é regular e assim o leitor roda também nos testes (Node).

export interface NfeItem {
  /** Número do item na nota (nItem). */
  index: number
  /** Código do produto no emitente (cProd). */
  supplierCode: string | null
  /** Código de barras (cEAN); null quando a nota diz "SEM GTIN". */
  barcode: string | null
  name: string
  ncm: string | null
  unit: string
  quantity: number
  unitPrice: number
  total: number
}

export interface NfeDocument {
  /** Chave de acesso (44 dígitos), quando presente. */
  key: string | null
  model: "55" | "65" | null
  number: string | null
  issuedAt: string | null
  issuerName: string | null
  issuerDocument: string | null
  items: NfeItem[]
}

function decode(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&")
    .trim()
}

/** Primeiro <tag>...</tag> (com ou sem prefixo de namespace) dentro do trecho. */
function tag(xml: string, name: string): string | null {
  const match = xml.match(new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`))
  return match ? decode(match[1]) : null
}

function blocks(xml: string, name: string) {
  const rx = new RegExp(`<(?:\\w+:)?${name}(\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`, "g")
  return Array.from(xml.matchAll(rx)).map((m) => ({ attrs: m[1] ?? "", body: m[2] }))
}

function toNumber(value: string | null) {
  const n = Number(value ?? "")
  return Number.isFinite(n) ? n : 0
}

function cleanBarcode(value: string | null) {
  if (!value) return null
  const digits = value.replace(/\D/g, "")
  // "SEM GTIN" ou vazio vira null; aceita GTIN-8, 12, 13 e 14.
  return digits.length >= 8 ? digits : null
}

export function parseNfeXml(xml: string): NfeDocument {
  if (!/<(?:\w+:)?infNFe\b/.test(xml)) {
    throw new Error("Este arquivo não parece ser o XML de uma NF-e ou NFC-e.")
  }

  const infNFe = xml.match(/<(?:\w+:)?infNFe\b([^>]*)>/)
  const idAttr = infNFe?.[1].match(/Id="(?:NFe)?(\d{44})"/)
  const ide = tag(xml, "ide") ?? ""
  const emit = tag(xml, "emit") ?? ""
  const model = tag(ide, "mod")

  const items = blocks(xml, "det").map((det, position) => {
    const prod = tag(det.body, "prod") ?? ""
    const nItem = det.attrs.match(/nItem="(\d+)"/)
    return {
      index: nItem ? Number(nItem[1]) : position + 1,
      supplierCode: tag(prod, "cProd"),
      barcode: cleanBarcode(tag(prod, "cEAN")) ?? cleanBarcode(tag(prod, "cEANTrib")),
      name: (tag(prod, "xProd") ?? "").replace(/\s+/g, " "),
      ncm: tag(prod, "NCM"),
      unit: (tag(prod, "uCom") ?? "UN").trim(),
      quantity: toNumber(tag(prod, "qCom")),
      unitPrice: toNumber(tag(prod, "vUnCom")),
      total: toNumber(tag(prod, "vProd")),
    }
  })

  if (items.length === 0) throw new Error("A nota não tem itens.")

  return {
    key: idAttr ? idAttr[1] : null,
    model: model === "55" || model === "65" ? model : null,
    number: tag(ide, "nNF"),
    issuedAt: tag(ide, "dhEmi") ?? tag(ide, "dEmi"),
    issuerName: tag(emit, "xFant") ?? tag(emit, "xNome"),
    issuerDocument: tag(emit, "CNPJ") ?? tag(emit, "CPF"),
    items: items.filter((item) => item.name),
  }
}

/** Unidade da nota -> unidade do cadastro (un, kg, l, cx...). */
export function normalizeUnit(unit: string) {
  const u = unit.trim().toLowerCase().replace(/\.$/, "")
  if (["un", "und", "unid", "unidade", "pc", "pç", "peca", "peça"].includes(u)) return "un"
  if (["kg", "kgs", "quilo"].includes(u)) return "kg"
  if (["l", "lt", "lts", "litro"].includes(u)) return "l"
  if (["g", "gr"].includes(u)) return "g"
  if (["ml"].includes(u)) return "ml"
  if (["cx", "caixa"].includes(u)) return "cx"
  if (["pct", "pc t", "pacote"].includes(u)) return "pct"
  if (["fd", "fardo"].includes(u)) return "fd"
  return u || "un"
}

export function isFractionalUnit(unit: string) {
  return ["kg", "g", "l", "ml"].includes(normalizeUnit(unit))
}
