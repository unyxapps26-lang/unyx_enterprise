import { createClient } from "@supabase/supabase-js"

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  const missing = [
    !supabaseUrl && "VITE_SUPABASE_URL",
    !supabasePublishableKey && "VITE_SUPABASE_PUBLISHABLE_KEY",
  ].filter(Boolean)

  throw new Error(
    `Supabase nao configurado. Defina ${missing.join(" e ")} em unyx-enterprise/.env.local e reinicie o servidor. Use a chave Publishable, nunca uma Secret.`
  )
}

/** Chegou pelo link de "esqueci minha senha": o app leva para a tela de nova senha. */
export const PASSWORD_RECOVERY_FLAG = "unyx-password-recovery"

// Lido antes de criar o cliente, que limpa o endereço ao abrir a sessão do link.
if (typeof window !== "undefined" && /(^|[#&?])type=recovery(&|$)/.test(window.location.hash + window.location.search)) {
  try {
    window.sessionStorage.setItem(PASSWORD_RECOVERY_FLAG, "1")
  } catch {
    // sem armazenamento de sessão: a tela de nova senha continua acessível pelo link direto
  }
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    autoRefreshToken: true,
    detectSessionInUrl: true,
    persistSession: true,
  },
})
