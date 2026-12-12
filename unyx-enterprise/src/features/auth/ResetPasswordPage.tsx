import { useState } from "react"
import type { FormEvent } from "react"
import { KeyRound, Loader2 } from "lucide-react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { useAuth } from "@/app/providers/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { setAccessMode } from "@/lib/accessMode"

import { clearRecoveryPending, finishPasswordReset } from "./passwordRecovery"

/** Tela aberta pelo link do e-mail "esqueci minha senha": define a nova senha. */
export function ResetPasswordPage() {
  const { session, loading: isLoading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.")
    if (password !== confirm) return setError("As senhas não conferem.")
    setSaving(true)
    try {
      await finishPasswordReset(password)
      toast.success("Senha alterada. As outras sessões abertas foram encerradas.")
      setAccessMode("system")
      void navigate("/app", { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar a senha.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[color:var(--bg-app)] p-6">
      <Card className="w-full max-w-md border border-[color:var(--border-soft)] bg-[color:var(--bg-surface)] shadow-[0_20px_48px_rgb(15_23_42/0.10)]">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-xl">
            <KeyRound className="size-5" />
            Criar nova senha
          </CardTitle>
          <p className="text-sm text-[color:var(--text-muted)]">
            {session?.user.email ? `Conta: ${session.user.email}` : "Defina a nova senha da sua conta."}
          </p>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
              <Loader2 className="size-4 animate-spin" /> Conferindo o link...
            </p>
          ) : !session ? (
            <div className="space-y-4 text-sm">
              <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                O link expirou ou já foi usado. Peça um novo em “Esqueci minha senha”.
              </p>
              <Button asChild className="w-full">
                <Link to="/login" onClick={clearRecoveryPending}>
                  Voltar para o login
                </Link>
              </Button>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={(event) => void submit(event)}>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="new-password">
                  Nova senha
                </label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <p className="text-xs text-[color:var(--text-muted)]">Mínimo de 8 caracteres.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="confirm-new-password">
                  Confirmar nova senha
                </label>
                <Input
                  id="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  required
                />
              </div>
              {error ? (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  {error}
                </div>
              ) : null}
              <Button className="w-full" type="submit" disabled={saving}>
                {saving ? "Salvando..." : "Salvar nova senha"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
