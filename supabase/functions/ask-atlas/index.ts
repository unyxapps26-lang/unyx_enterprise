// O Unyx pergunta ao Atlas (assistente pessoal do usuário).
//
// Chamado pelo app com o JWT do usuário (verify_jwt = true). Usa a chave "atlas_..." que o usuário
// colou em Configurações > Atlas (tabela atlas_link_keys, só service role lê) e repassa a pergunta
// para a função atlas-link do projeto do Atlas, que responde com a memória, tarefas, notas e
// pesquisa do Atlas daquele usuário.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.105.1"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

const ATLAS_LINK_URL =
  Deno.env.get("ATLAS_LINK_URL") ?? "https://hqfezdzvsmuakheldtcr.supabase.co/functions/v1/atlas-link"

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } })
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (request.method !== "POST") return json({ error: "Método não permitido" }, 405)

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!
  const jwt = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? ""
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } })

  const user = await admin.auth.getUser(jwt)
  if (user.error || !user.data.user) return json({ error: "Sessão inválida" }, 401)

  const profile = await admin
    .from("user_profiles")
    .select("id, name, active")
    .eq("auth_user_id", user.data.user.id)
    .maybeSingle()
  if (!profile.data?.active) return json({ error: "Perfil não encontrado" }, 403)

  const key = await admin.from("atlas_link_keys").select("atlas_key").eq("user_profile_id", profile.data.id).maybeSingle()
  if (!key.data?.atlas_key) {
    return json({ error: "Conecte o Atlas primeiro: cole a chave do Atlas em Configurações > Atlas." }, 400)
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return json({ error: "Corpo inválido" }, 400)
  }
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 4000) : ""
  if (!question) return json({ error: "Escreva a pergunta" }, 400)
  const history = Array.isArray(body.history) ? body.history.slice(-10) : []

  const upstream = await fetch(ATLAS_LINK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-atlas-key": key.data.atlas_key },
    body: JSON.stringify({ question, history, from: "unyx", asker: profile.data.name }),
  }).catch(() => null)
  if (!upstream) return json({ error: "Não consegui falar com o Atlas agora." }, 502)

  const payload = await upstream.json().catch(() => ({}))
  if (upstream.status === 401) {
    return json({ error: "O Atlas recusou a chave. Gere outra no Atlas e cole aqui de novo." }, 400)
  }
  if (upstream.status === 429) return json({ error: "O Atlas atingiu o limite de mensagens de hoje." }, 429)
  if (!upstream.ok) return json({ error: payload?.error ?? "O Atlas não conseguiu responder." }, 502)
  return json({ answer: payload.answer ?? "", used: payload.used ?? [] })
})
