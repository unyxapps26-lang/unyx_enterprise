import { useCallback, useState } from "react"

export type ResponseDraft = { answers: Record<string, string>; notes: string; step: number }

const PREFIX = "unyx-operational-form-draft:"
const EMPTY: ResponseDraft = { answers: {}, notes: "", step: 0 }

// O rascunho fica neste navegador, separado por usuário: num terminal compartilhado
// da frente de loja um colaborador não vê o que o outro deixou pela metade.
function storageKey(userId: string, formId: string) {
  return `${PREFIX}${userId}:${formId}`
}

function safeStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function readStoredIds(userId: string) {
  const storage = safeStorage()
  const ids = new Set<string>()
  if (!storage) return ids
  try {
    for (const key of Object.keys(storage)) {
      if (!key.startsWith(PREFIX)) continue
      const rest = key.slice(PREFIX.length)
      // Formato antigo (sem usuário): não dá para saber de quem é, então descarta.
      if (!rest.includes(":")) storage.removeItem(key)
      else if (rest.startsWith(`${userId}:`)) ids.add(rest.slice(userId.length + 1))
    }
  } catch {
    // armazenamento bloqueado: segue sem rascunhos
  }
  return ids
}

function readStored(userId: string, formId: string): ResponseDraft | null {
  try {
    const value = safeStorage()?.getItem(storageKey(userId, formId))
    if (!value) return null
    const parsed = JSON.parse(value) as Partial<ResponseDraft>
    return { answers: parsed.answers ?? {}, notes: parsed.notes ?? "", step: 0 }
  } catch {
    return null
  }
}

function hasContent(draft: ResponseDraft) {
  return Boolean(draft.notes.trim()) || Object.values(draft.answers).some((value) => value.trim())
}

/**
 * Respostas em andamento, uma por formulário. Trocar de formulário, buscar ou mudar de
 * página não apaga nada: ao voltar, o preenchimento continua de onde parou.
 */
export function useFormResponseDrafts(userId: string) {
  const [working, setWorking] = useState<Record<string, ResponseDraft>>({})
  const [storedIds, setStoredIds] = useState(() => readStoredIds(userId))

  const get = useCallback(
    (formId: string) => {
      const current = working[formId]
      if (current) return { draft: current, recovered: false }
      const stored = storedIds.has(formId) ? readStored(userId, formId) : null
      return { draft: stored ?? EMPTY, recovered: Boolean(stored) }
    },
    [storedIds, userId, working]
  )

  const update = useCallback(
    (formId: string, patch: Partial<ResponseDraft>) => {
      setWorking((current) => {
        const base = current[formId] ?? readStored(userId, formId) ?? EMPTY
        return { ...current, [formId]: { ...base, ...patch } }
      })
    },
    [userId]
  )

  const save = useCallback(
    (formId: string) => {
      const draft = working[formId] ?? readStored(userId, formId)
      if (!draft) return false
      try {
        safeStorage()?.setItem(
          storageKey(userId, formId),
          JSON.stringify({ answers: draft.answers, notes: draft.notes })
        )
      } catch {
        return false
      }
      setStoredIds((current) => new Set(current).add(formId))
      return true
    },
    [userId, working]
  )

  const discard = useCallback(
    (formId: string) => {
      try {
        safeStorage()?.removeItem(storageKey(userId, formId))
      } catch {
        // nada a fazer
      }
      setWorking((current) => {
        const next = { ...current }
        delete next[formId]
        return next
      })
      setStoredIds((current) => {
        const next = new Set(current)
        next.delete(formId)
        return next
      })
    },
    [userId]
  )

  const hasProgress = useCallback(
    (formId: string) => storedIds.has(formId) || hasContent(get(formId).draft),
    [get, storedIds]
  )

  return { get, update, save, discard, hasProgress, storedIds }
}
