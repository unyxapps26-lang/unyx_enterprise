// Imagens do editor de cartazes no Storage (bucket "poster-assets").
//
// O espaço de trabalho guarda imagens como data URL (templates importados, imagens do cartaz,
// miniaturas de versões). Antes de ir para a nuvem, cada imagem grande vira uma referência
// "asset:<caminho>" e sobe uma única vez para o Storage (o caminho é o hash do conteúdo).
// Ao carregar, as referências voltam a ser data URL: o SVG do cartaz precisa da imagem
// embutida para exportar PNG/PDF.

export const POSTER_ASSETS_BUCKET = "poster-assets"
export const ASSET_REF_PREFIX = "asset:"
// Miniaturas pequenas continuam embutidas: não compensa um arquivo por elas.
export const MIN_EXTERNAL_ASSET_LENGTH = 16_000

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
}

export function isExternalizableDataUrl(value: string) {
  return value.length >= MIN_EXTERNAL_ASSET_LENGTH && /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(value)
}

export function dataUrlMime(value: string) {
  return value.slice(5, value.search(/[;,]/))
}

/** Troca, em profundidade, as strings para as quais `replace` devolve um valor. */
export function mapStrings(value: unknown, replace: (text: string) => string | undefined): unknown {
  if (typeof value === "string") return replace(value) ?? value
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, replace))
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, mapStrings(item, replace)])
    )
  }
  return value
}

export function collectStrings(value: unknown, test: (text: string) => boolean, into = new Set<string>()) {
  if (typeof value === "string") {
    if (test(value)) into.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectStrings(item, test, into))
  } else if (value && typeof value === "object") {
    Object.values(value as Record<string, unknown>).forEach((item) => collectStrings(item, test, into))
  }
  return into
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function assetPathFor(folder: string, dataUrl: string) {
  const extension = EXTENSIONS[dataUrlMime(dataUrl)] ?? "bin"
  return `${folder}/${await sha256Hex(dataUrl)}.${extension}`
}

export async function blobToDataUrl(blob: Blob, fallbackType = "application/octet-stream") {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  // Em blocos: String.fromCharCode com milhões de argumentos estoura a pilha.
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }
  return `data:${blob.type || fallbackType};base64,${btoa(binary)}`
}

export type AssetStore = {
  /** Sobe o arquivo; já existir no caminho conta como sucesso. */
  upload: (path: string, blob: Blob, contentType: string) => Promise<void>
  download: (path: string) => Promise<Blob>
}

export class AssetStorageUnavailableError extends Error {}

/**
 * Cache por sessão: imagem já enviada não é enviada de novo, e imagem já baixada não é
 * baixada de novo.
 */
export function createAssetCache(store: AssetStore) {
  const pathByDataUrl = new Map<string, string>()
  const dataUrlByPath = new Map<string, string>()

  const remember = (dataUrl: string, path: string) => {
    pathByDataUrl.set(dataUrl, path)
    dataUrlByPath.set(path, dataUrl)
  }

  /** Sobe uma imagem (de qualquer tamanho) para a pasta e devolve o caminho. */
  async function put(dataUrl: string, folder: string) {
    const known = pathByDataUrl.get(dataUrl)
    if (known && known.startsWith(`${folder}/`)) return known
    const path = await assetPathFor(folder, dataUrl)
    await store.upload(path, await (await fetch(dataUrl)).blob(), dataUrlMime(dataUrl))
    remember(dataUrl, path)
    return path
  }

  /** Baixa uma imagem do Storage como data URL. */
  async function get(path: string) {
    const [hydrated] = await hydrate([`${ASSET_REF_PREFIX}${path}`])
    return hydrated
  }

  /** Imagens grandes viram "asset:<caminho>" e sobem para a pasta indicada. */
  async function dehydrate<Value>(value: Value, folder: string): Promise<Value> {
    const dataUrls = collectStrings(value, isExternalizableDataUrl)
    for (const dataUrl of dataUrls) {
      const known = pathByDataUrl.get(dataUrl)
      if (known && known.startsWith(`${folder}/`)) continue
      const path = await assetPathFor(folder, dataUrl)
      const blob = await (await fetch(dataUrl)).blob()
      await store.upload(path, blob, dataUrlMime(dataUrl))
      remember(dataUrl, path)
    }
    return mapStrings(value, (text) => {
      const path = pathByDataUrl.get(text)
      return path && path.startsWith(`${folder}/`) ? `${ASSET_REF_PREFIX}${path}` : undefined
    }) as Value
  }

  /** Referências "asset:<caminho>" voltam a ser data URL. */
  async function hydrate<Value>(value: Value): Promise<Value> {
    const refs = collectStrings(value, (text) => text.startsWith(ASSET_REF_PREFIX))
    await Promise.all(
      Array.from(refs, async (ref) => {
        const path = ref.slice(ASSET_REF_PREFIX.length)
        if (dataUrlByPath.has(path)) return
        const extension = path.split(".").pop() ?? ""
        const type = Object.entries(EXTENSIONS).find(([, ext]) => ext === extension)?.[0]
        remember(await blobToDataUrl(await store.download(path), type), path)
      })
    )
    return mapStrings(value, (text) =>
      text.startsWith(ASSET_REF_PREFIX) ? dataUrlByPath.get(text.slice(ASSET_REF_PREFIX.length)) : undefined
    ) as Value
  }

  return { dehydrate, hydrate, put, get }
}

/** Store real, no Supabase Storage. */
export async function supabaseAssetStore(): Promise<AssetStore> {
  const { supabase } = await import("@/lib/supabase")
  const bucket = () => supabase.storage.from(POSTER_ASSETS_BUCKET)
  return {
    async upload(path, blob, contentType) {
      const { error } = await bucket().upload(path, blob, { contentType, upsert: false })
      if (!error) return
      const message = error.message.toLowerCase()
      if (message.includes("exists") || message.includes("duplicate")) return
      if (message.includes("bucket not found")) {
        throw new AssetStorageUnavailableError("Armazenamento de imagens do editor ainda não configurado.")
      }
      throw new Error(`Falha ao enviar imagem: ${error.message}`)
    },
    async download(path) {
      const { data, error } = await bucket().download(path)
      if (error || !data) throw new Error(`Falha ao baixar imagem do cartaz${error ? `: ${error.message}` : "."}`)
      return data
    },
  }
}

// ---------------------------------------------------------------- importação

export const MAX_TEMPLATE_FILE_BYTES = 25 * 1024 * 1024
// Lado maior de um template raster: sobra para A2 a 150 DPI; acima disso só pesa.
export const MAX_TEMPLATE_SIDE_PX = 5000

export function downscaledSize(width: number, height: number, maxSide = MAX_TEMPLATE_SIDE_PX) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale), scaled: scale < 1 }
}
