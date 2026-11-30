import { describe, expect, it } from "vitest"

import {
  ASSET_REF_PREFIX,
  createAssetCache,
  downscaledSize,
  isExternalizableDataUrl,
  type AssetStore,
} from "../posterAssets"

function bigPng(seed: string) {
  const payload = btoa(seed.repeat(20_000))
  return `data:image/png;base64,${payload}`
}

function memoryStore() {
  const files = new Map<string, Blob>()
  const uploads: string[] = []
  const store: AssetStore = {
    async upload(path, blob) {
      uploads.push(path)
      files.set(path, blob)
    },
    async download(path) {
      const blob = files.get(path)
      if (!blob) throw new Error(`missing ${path}`)
      return blob
    },
  }
  return { store, files, uploads }
}

describe("poster assets in storage", () => {
  it("only moves large embedded images", () => {
    expect(isExternalizableDataUrl(bigPng("a"))).toBe(true)
    expect(isExternalizableDataUrl("data:image/png;base64,AAAA")).toBe(false)
    expect(isExternalizableDataUrl("ARROZ TIPO 1")).toBe(false)
  })

  it("replaces images with references, uploads each one once and restores them", async () => {
    const { store, uploads } = memoryStore()
    const cache = createAssetCache(store)
    const image = bigPng("x")
    const workspace = {
      fields: { produto: "ARROZ" },
      uploadedTemplates: [{ id: "upload:a", dataUrl: image }],
      queue: [{ customElements: [{ kind: "image", src: image }] }],
      thumbnail: "data:image/jpeg;base64,AAAA",
    }

    const stored = await cache.dehydrate(workspace, "org/users/u1")
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatch(/^org\/users\/u1\/[0-9a-f]{64}\.png$/)
    expect(stored.uploadedTemplates[0].dataUrl).toBe(`${ASSET_REF_PREFIX}${uploads[0]}`)
    expect(stored.queue[0].customElements[0].src).toBe(`${ASSET_REF_PREFIX}${uploads[0]}`)
    expect(stored.thumbnail).toBe(workspace.thumbnail)
    expect(stored.fields).toEqual(workspace.fields)

    await cache.dehydrate(workspace, "org/users/u1")
    expect(uploads).toHaveLength(1)

    const fresh = createAssetCache(store)
    const restored = await fresh.hydrate(stored)
    expect(restored).toEqual(workspace)
  })

  it("uploads again into a different folder (shared with a branch)", async () => {
    const { store, uploads } = memoryStore()
    const cache = createAssetCache(store)
    const image = bigPng("y")
    await cache.dehydrate({ image }, "org/users/u1")
    const shared = await cache.dehydrate({ image }, "org/branches/b1")
    expect(uploads).toHaveLength(2)
    expect(shared.image.startsWith(`${ASSET_REF_PREFIX}org/branches/b1/`)).toBe(true)
  })

  it("limits the largest side of imported templates", () => {
    expect(downscaledSize(10000, 5000)).toEqual({ width: 5000, height: 2500, scaled: true })
    expect(downscaledSize(2480, 3508)).toEqual({ width: 2480, height: 3508, scaled: false })
  })
})
