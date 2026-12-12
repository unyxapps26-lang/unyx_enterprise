// Confirmação de e-mail no cadastro: reenvio do link e mensagens do login em português.

import { supabase } from "@/lib/supabase"

import { recoveryErrorMessage } from "./passwordRecovery"

/** Endereço para onde o link de confirmação leva (respeita o caminho do GitHub Pages). */
export function confirmRedirectUrl(origin = window.location.origin, base = import.meta.env.BASE_URL) {
  return `${origin}${base.replace(/\/$/, "")}/access`
}

export function isEmailNotConfirmed(error: unknown) {
  const err = error as { code?: string; message?: string } | null
  return err?.code === "email_not_confirmed" || /email not confirmed/i.test(err?.message ?? "")
}

/** Erros do login com e-mail traduzidos; o caso "não confirmado" ganha o botão de reenvio. */
export function signInErrorMessage(error: unknown) {
  if (isEmailNotConfirmed(error)) {
    return "Seu e-mail ainda não foi confirmado. Abra o link que enviamos no cadastro (confira o spam) ou peça outro abaixo."
  }
  const message = error instanceof Error ? error.message : String(error ?? "")
  if (/invalid login credentials/i.test(message)) return "E-mail ou senha incorretos."
  if (/user already registered/i.test(message)) return "Já existe uma conta com esse e-mail. Entre ou use “Esqueci minha senha”."
  return recoveryErrorMessage(error)
}

export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.trim(),
    options: { emailRedirectTo: confirmRedirectUrl() },
  })
  if (error) throw new Error(recoveryErrorMessage(error))
}
