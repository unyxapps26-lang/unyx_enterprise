// "Esqueci minha senha": envio do link e marca de recuperação em andamento.

import { PASSWORD_RECOVERY_FLAG, supabase } from "@/lib/supabase"

export const RESET_PASSWORD_PATH = "/redefinir-senha"

/** Endereço absoluto da tela de nova senha (respeita o caminho do GitHub Pages). */
export function resetPasswordUrl(origin = window.location.origin, base = import.meta.env.BASE_URL) {
  return `${origin}${base.replace(/\/$/, "")}${RESET_PASSWORD_PATH}`
}

/** Traduz os erros do Supabase Auth mais comuns neste fluxo. */
export function recoveryErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "")
  const wait = message.match(/after (\d+) seconds?/i)
  if (wait) return `Por segurança, aguarde ${wait[1]} segundos para pedir outro link.`
  if (/rate limit/i.test(message)) return "Muitos pedidos de e-mail agora. Tente de novo em alguns minutos."
  if (/same.*password|different from the old/i.test(message)) return "A nova senha precisa ser diferente da atual."
  if (/weak|at least/i.test(message)) return "Senha fraca: use pelo menos 8 caracteres."
  if (/expired|invalid/i.test(message)) return "O link expirou ou já foi usado. Peça um novo em “Esqueci minha senha”."
  return message || "Não foi possível continuar."
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetPasswordUrl() })
  if (error) throw new Error(recoveryErrorMessage(error))
}

export function isRecoveryPending() {
  try {
    return window.sessionStorage.getItem(PASSWORD_RECOVERY_FLAG) === "1"
  } catch {
    return false
  }
}

export function clearRecoveryPending() {
  try {
    window.sessionStorage.removeItem(PASSWORD_RECOVERY_FLAG)
  } catch {
    // nada a limpar
  }
}

/** Grava a nova senha e encerra as outras sessões abertas com a senha antiga. */
export async function finishPasswordReset(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(recoveryErrorMessage(error))
  clearRecoveryPending()
  await supabase.auth.signOut({ scope: "others" }).catch(() => undefined)
}
