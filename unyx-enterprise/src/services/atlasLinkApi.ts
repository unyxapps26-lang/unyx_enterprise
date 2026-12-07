import { supabase } from "@/lib/supabase"

/** Ponte com o app Atlas (supabase/atlas_bridge.sql + Edge Functions atlas-bridge e ask-atlas). */
export interface AtlasLinkStatus {
  token_active: boolean
  token_created_at: string | null
  token_last_used_at: string | null
  atlas_key_set: boolean
}

export interface AtlasTurn {
  role: "user" | "assistant"
  content: string
}

function fail(error: { message?: string } | null | undefined, fallback: string): never {
  const message = error?.message ?? fallback
  if (message.includes("atlas_bridge_status") || message.includes("PGRST202")) {
    throw new Error("A ponte com o Atlas ainda não foi instalada no banco (rode supabase/atlas_bridge.sql).")
  }
  throw new Error(message)
}

export async function getAtlasLinkStatus(): Promise<AtlasLinkStatus> {
  const { data, error } = await supabase.rpc("atlas_bridge_status")
  if (error) fail(error, "Não foi possível ler a conexão com o Atlas")
  return data as AtlasLinkStatus
}

/** Gera um código novo (o anterior deixa de funcionar). Só é mostrado uma vez. */
export async function createAtlasBridgeToken(): Promise<string> {
  const { data, error } = await supabase.rpc("create_atlas_bridge_token")
  if (error) fail(error, "Não foi possível gerar o código")
  return data as string
}

export async function revokeAtlasBridgeToken(): Promise<void> {
  const { error } = await supabase.rpc("revoke_atlas_bridge_token")
  if (error) fail(error, "Não foi possível desconectar")
}

export async function setAtlasLinkKey(key: string | null): Promise<void> {
  const { error } = await supabase.rpc("set_atlas_link_key", { p_key: key ?? "" })
  if (error) fail(error, "Não foi possível salvar a chave")
}

export async function askAtlas(question: string, history: AtlasTurn[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ answer?: string; error?: string }>("ask-atlas", {
    body: { question, history },
  })
  if (error) {
    // functions.invoke esconde o corpo do erro; tenta ler a mensagem do servidor.
    const context = (error as { context?: Response }).context
    const body = context ? await context.json().catch(() => null) : null
    throw new Error(body?.error ?? error.message ?? "O Atlas não respondeu")
  }
  if (data?.error) throw new Error(data.error)
  return data?.answer ?? ""
}
