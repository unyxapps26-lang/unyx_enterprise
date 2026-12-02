import { getCell } from "@/lib/spreadsheet"
import type { SpreadsheetRow } from "@/lib/spreadsheet"

import { parsePrice } from "./posterPrice"

// Campos de um cartaz vindos de uma linha da planilha.
export interface SheetPoster {
  produto: string
  descricao: string
  complemento: string
  /** Preço antigo ("DE R$ 12,00"); vazio = cartaz sem DE/POR. */
  preco_de: string
  preco_reais: string
  preco_centavos: string
  unidade: string
  validade: string
  observacao: string
}

export const SHEET_HEADERS = ["Produto", "Descrição", "Complemento", "Preço De", "Preço", "Unidade", "Validade", "Observação"]
export const MAX_SHEET_POSTERS = 200

const UTF8_BOM = String.fromCharCode(0xfeff)

function text(value: unknown) {
  if (value instanceof Date) return ""
  return String(value ?? "").trim()
}

// Preço: aceita 24,99 · 24.99 · "R$ 24,99" · 24,9 (vira 24,90) · 24 (sem centavos).
function priceFrom(value: unknown) {
  const { reais, centavos } = parsePrice(text(value))
  return { reais, centavos: centavos.length === 1 ? `${centavos}0` : centavos }
}

// Preço DE: mesmo formato do preço ("12,00"); vazio fica vazio.
function oldPriceFrom(value: unknown) {
  const { reais, centavos } = priceFrom(value)
  if (!reais) return ""
  return `${reais},${(centavos || "00").padEnd(2, "0")}`
}

// Validade: texto livre, ou uma data (vira "OFERTA VÁLIDA ATÉ 25/05").
function validityFrom(value: unknown) {
  if (value instanceof Date) {
    const day = String(value.getUTCDate()).padStart(2, "0")
    const month = String(value.getUTCMonth() + 1).padStart(2, "0")
    return `OFERTA VÁLIDA ATÉ ${day}/${month}`
  }
  return text(value)
}

export function postersFromRows(rows: SpreadsheetRow[]) {
  const posters: SheetPoster[] = []
  let skipped = 0

  for (const row of rows) {
    const produto = text(getCell(row, ["produto", "nome", "nome do produto", "item", "descricao do produto"]))
    if (!produto) {
      skipped += 1
      continue
    }
    const priceCell = getCell(row, ["preco", "preço", "valor", "preco de venda", "preço de venda"])
    let price = priceFrom(priceCell)
    if (!price.reais) {
      // Também aceita as colunas separadas "reais" e "centavos".
      const reais = text(getCell(row, ["reais", "r$ inteiro", "preco reais"]))
      const centavos = text(getCell(row, ["centavos", "preco centavos"]))
      price = priceFrom(`${reais},${centavos}`)
    }
    posters.push({
      produto,
      descricao: text(getCell(row, ["descricao", "descrição", "detalhe"])),
      complemento: text(getCell(row, ["complemento", "adicional", "promocao", "promoção"])),
      preco_de: oldPriceFrom(getCell(row, ["preco de", "preço de", "de", "preco antigo", "preço antigo", "preco normal", "preço normal"])),
      preco_reais: price.reais,
      preco_centavos: price.centavos,
      unidade: text(getCell(row, ["unidade", "un", "medida"])),
      validade: validityFrom(getCell(row, ["validade", "oferta", "valido ate", "válido até"])),
      observacao: text(getCell(row, ["observacao", "observação", "obs", "rodape", "rodapé"])),
    })
  }

  return { posters: posters.slice(0, MAX_SHEET_POSTERS), skipped, truncated: posters.length > MAX_SHEET_POSTERS }
}

// Modelo em CSV com ";" (abre direto no Excel em português; salve como .xlsx se preferir).
export function sheetTemplateCsv() {
  const example = ["ARROZ TIPO 1", "PACOTE 5KG", "LEVE 3 PAGUE 2", "29,99", "24,99", "UNID", "OFERTA VÁLIDA ATÉ 25/05", "ENQUANTO DURAREM OS ESTOQUES"]
  return `${UTF8_BOM}${SHEET_HEADERS.join(";")}\r\n${example.join(";")}\r\n`
}

// ---------------------------------------------------------------- cadastro de produtos

export type PosterSourceProduct = {
  name: string
  brand: string | null
  size_label: string | null
  description: string | null
  price: number
  unit: string
}

const UNIT_LABELS: Record<string, string> = {
  un: "UNID",
  und: "UNID",
  unid: "UNID",
  unidade: "UNID",
  pc: "UNID",
  pç: "UNID",
  kg: "KG",
  g: "G",
  l: "L",
  lt: "L",
  ml: "ML",
  cx: "CX",
  pct: "PCT",
  pt: "PCT",
  dz: "DZ",
}

export function posterUnit(unit: string | null | undefined) {
  const clean = (unit ?? "").trim()
  return UNIT_LABELS[clean.toLocaleLowerCase("pt-BR")] ?? clean.toLocaleUpperCase("pt-BR")
}

// Cartaz a partir do cadastro: nome, marca/tamanho, preço e unidade. Validade e rodapé ficam
// com o que já está no cartaz (são da campanha, não do produto).
export function posterFromProduct(
  product: PosterSourceProduct,
  keep: Pick<SheetPoster, "complemento" | "validade" | "observacao">
): SheetPoster {
  const detail = [product.brand, product.size_label].map((part) => part?.trim()).filter(Boolean).join(" ")
  const price = Number.isFinite(product.price) && product.price > 0
    ? priceFrom(product.price.toFixed(2).replace(".", ","))
    : { reais: "", centavos: "" }
  return {
    produto: product.name.trim().toLocaleUpperCase("pt-BR"),
    descricao: (detail || product.description?.trim().slice(0, 60) || "").toLocaleUpperCase("pt-BR"),
    complemento: keep.complemento,
    // Preço antigo é do produto anterior: ao trocar de produto o DE fica vazio.
    preco_de: "",
    preco_reais: price.reais,
    preco_centavos: price.centavos,
    unidade: posterUnit(product.unit),
    validade: keep.validade,
    observacao: keep.observacao,
  }
}

// Busca sem acento por nome, código de barras, SKU ou marca.
export function matchesProductSearch(
  product: { name: string; barcode: string | null; sku: string | null; brand: string | null },
  query: string
) {
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR")
  const terms = normalize(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const haystack = normalize([product.name, product.barcode, product.sku, product.brand].filter(Boolean).join(" "))
  return terms.every((term) => haystack.includes(term))
}
