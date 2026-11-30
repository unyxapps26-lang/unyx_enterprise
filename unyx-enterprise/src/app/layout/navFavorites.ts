import { useCallback, useState } from "react"

// Atalhos fixos da barra (por usuário, só neste navegador).
const PREFIX = "unyx-nav-favorites-v1"
export const MAX_FAVORITES = 5

function key(userId: string) {
  return `${PREFIX}:${userId}`
}

export function readFavorites(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(key(userId))
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(0, MAX_FAVORITES) : []
  } catch {
    return []
  }
}

function writeFavorites(userId: string, paths: string[]) {
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(paths.slice(0, MAX_FAVORITES)))
  } catch {
    // armazenamento indisponível (aba privada): os atalhos valem só nesta sessão
  }
}

/** Adiciona ou remove; ao passar do limite, o mais antigo sai. */
export function toggleFavorite(current: string[], path: string) {
  if (current.includes(path)) return current.filter((p) => p !== path)
  return [...current, path].slice(-MAX_FAVORITES)
}

export function useNavFavorites(userId: string | undefined) {
  const [favorites, setFavorites] = useState<string[]>(() => (userId ? readFavorites(userId) : []))
  const [loadedFor, setLoadedFor] = useState(userId)
  if (userId !== loadedFor) {
    setLoadedFor(userId)
    setFavorites(userId ? readFavorites(userId) : [])
  }

  const toggle = useCallback(
    (path: string) => {
      setFavorites((current) => {
        const next = toggleFavorite(current, path)
        if (userId) writeFavorites(userId, next)
        return next
      })
    },
    [userId]
  )

  return { favorites, toggle, isFavorite: (path: string) => favorites.includes(path) }
}

/** Normaliza para busca: minúsculas e sem acento. */
export function searchKey(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
}

/** Todas as palavras digitadas precisam aparecer (em qualquer ordem). */
export function matchesQuery(haystack: string, query: string) {
  const words = searchKey(query).split(/\s+/).filter(Boolean)
  const target = searchKey(haystack)
  return words.every((w) => target.includes(w))
}
