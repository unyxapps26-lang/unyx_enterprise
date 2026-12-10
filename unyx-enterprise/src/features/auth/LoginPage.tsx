import { useState } from "react"
import type { FormEvent } from "react"
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Coffee,
  Eye,
  EyeOff,
  History,
  Loader2,
  MonitorSmartphone,
  Radio,
  Store,
} from "lucide-react"
import { Navigate, useSearchParams } from "react-router-dom"

import { useAuth } from "@/app/providers/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  normalizeStaffCode,
  staffEmail,
  staffLoginErrorMessage,
} from "@/features/staff/staffAccess"
import { getAccessMode, setAccessMode } from "@/lib/accessMode"

type AuthMode = "sign-in" | "staff" | "sign-up"

// O computador lembra a loja do último fiscal: no dia a dia ele digita só código e senha.
const STAFF_STORE_KEY = "unyx-staff-store"

function readStoredStore() {
  try {
    return window.localStorage.getItem(STAFF_STORE_KEY) ?? ""
  } catch {
    return ""
  }
}

export function LoginPage() {
  const { session, signIn, signUp } = useAuth()
  const [searchParams] = useSearchParams()
  // O link de entrada do fiscal (/login?loja=xxx) já traz a loja. Sem link, o computador que já
  // recebeu um fiscal abre direto na entrada do fiscal; os outros, no login da empresa.
  const linkStore = normalizeStaffCode(searchParams.get("loja") ?? "")
  const [mode, setMode] = useState<AuthMode>(() =>
    linkStore || readStoredStore() ? "staff" : "sign-in"
  )
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [staffStore, setStaffStore] = useState(() => linkStore || readStoredStore())
  const [staffCode, setStaffCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (session) {
    if (!getAccessMode()) setAccessMode("system")
    return <Navigate to="/app" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setMessage(null)

    if (mode === "sign-up" && password !== confirmPassword) {
      setError("As senhas não conferem.")
      return
    }

    setIsSubmitting(true)

    try {
      if (mode === "sign-up") {
        const result = await signUp(email, password)

        if (result.needsEmailConfirmation) {
          setMessage(
            "Cadastro criado. Confirme seu email e depois faça login para acessar o sistema."
          )
        }

        return
      }

      if (mode === "staff") {
        await signIn(staffEmail(staffStore, staffCode), password)
        try {
          window.localStorage.setItem(STAFF_STORE_KEY, normalizeStaffCode(staffStore))
        } catch {
          // sem armazenamento local: o fiscal digita a loja na próxima vez
        }
        return
      }

      await signIn(email, password)
    } catch (authError) {
      setError(
        mode === "staff"
          ? staffLoginErrorMessage(authError)
          : authError instanceof Error
            ? authError.message
            : "Não foi possível continuar."
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError(null)
    setMessage(null)
    setConfirmPassword("")
  }

  const modeCopy: Record<AuthMode, { title: string; subtitle: string }> = {
    "sign-in": {
      title: "Entrar no Unyx Ops",
      subtitle: "Acesse o painel com o email da sua conta.",
    },
    staff: {
      title: "Entrada do fiscal",
      subtitle: "Use o código da loja e o seu código de acesso.",
    },
    "sign-up": {
      title: "Criar conta",
      subtitle: "Cadastre-se e configure a empresa em seguida.",
    },
  }

  const tabs: { value: AuthMode; label: string }[] = [
    { value: "sign-in", label: "Entrar" },
    { value: "sign-up", label: "Criar conta" },
  ]

  return (
    <main className="grid min-h-screen bg-[color:var(--bg-app)] lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-[color:var(--nav-bg)] p-12 text-[color:var(--nav-text)] lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse at 30% 40%, black 20%, transparent 75%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 top-1/3 size-[28rem] rounded-full bg-indigo-500/25 blur-3xl"
        />

        <Brand inverse />

        <div className="relative max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-[color:var(--nav-text-muted)]">
            <Radio className="size-4 text-indigo-300" />
            Operação de loja em tempo real
          </div>
          <h1 className="text-4xl font-semibold tracking-tight text-white xl:text-5xl">
            O que está acontecendo agora no chão da loja.
          </h1>
          <p className="mt-5 text-base leading-7 text-[color:var(--nav-text-muted)]">
            Escala, intervalos, caixas e ocorrências em um painel ao vivo para
            gerente, supervisor e fiscal. O atraso aparece antes de virar fila.
          </p>

          <ul className="mt-10 space-y-4">
            {highlights.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                  <Icon className="size-4 text-indigo-300" />
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{title}</div>
                  <div className="text-sm text-[color:var(--nav-text-muted)]">{text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-sm text-[color:var(--nav-text-muted)]">
          © {new Date().getFullYear()} Unyx Enterprise
        </div>
      </section>

      <section className="flex flex-col items-center justify-center gap-8 p-6">
        <div className="lg:hidden">
          <Brand />
        </div>

        <Card className="w-full max-w-md border border-[color:var(--border-soft)] bg-[color:var(--bg-surface)] shadow-[0_20px_48px_rgb(15_23_42/0.10)]">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">{modeCopy[mode].title}</CardTitle>
            <p className="text-sm text-[color:var(--text-muted)]">{modeCopy[mode].subtitle}</p>
          </CardHeader>
          <CardContent>
            {mode === "staff" ? null : (
              <div
                role="tablist"
                aria-label="Tipo de acesso"
                className="mb-5 grid grid-cols-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--bg-surface-soft)] p-1"
              >
                {tabs.map((tab) => (
                  <Button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.value}
                    variant={mode === tab.value ? "default" : "ghost"}
                    onClick={() => changeMode(tab.value)}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              {mode === "staff" ? (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="staff-store">
                      Código da loja
                    </label>
                    <Input
                      id="staff-store"
                      value={staffStore}
                      onChange={(event) => setStaffStore(normalizeStaffCode(event.target.value))}
                      placeholder="ex.: loja01"
                      autoComplete="off"
                      autoCapitalize="none"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="staff-code">
                      Código de acesso
                    </label>
                    <Input
                      id="staff-code"
                      value={staffCode}
                      onChange={(event) => setStaffCode(normalizeStaffCode(event.target.value))}
                      placeholder="Seu código de fiscal"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoFocus={Boolean(staffStore)}
                      required
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="email">
                    Email
                  </label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="voce@empresa.com.br"
                    autoComplete="email"
                    required
                  />
                </div>
              )}

              <PasswordField
                id="password"
                label="Senha"
                value={password}
                onChange={setPassword}
                autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                hint={mode === "sign-up" ? "Mínimo de 6 caracteres." : undefined}
              />

              {mode === "sign-up" ? (
                <PasswordField
                  id="confirm-password"
                  label="Confirmar senha"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  autoComplete="new-password"
                />
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300"
                >
                  {error}
                </div>
              ) : null}

              {message ? (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300"
                >
                  {message}
                </div>
              ) : null}

              <Button className="w-full" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Aguarde...
                  </>
                ) : (
                  <>
                    {mode === "sign-up" ? "Criar conta" : "Entrar"}
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </form>

            {mode === "staff" ? (
              <button
                type="button"
                onClick={() => changeMode("sign-in")}
                className="mt-5 inline-flex items-center gap-1.5 text-sm text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
              >
                <ArrowLeft className="size-4" />
                Entrar com email da empresa
              </button>
            ) : mode === "sign-in" ? (
              <div className="mt-5 border-t border-[color:var(--border-soft)] pt-4">
                <button
                  type="button"
                  onClick={() => changeMode("staff")}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-[color:var(--bg-surface-soft)]"
                >
                  <Store className="size-4 shrink-0 text-[color:var(--text-muted)]" />
                  <span>
                    <span className="font-medium">É fiscal de uma loja?</span>{" "}
                    <span className="text-[color:var(--text-muted)]">
                      Entre com o código da loja.
                    </span>
                  </span>
                </button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </main>
  )
}

const highlights = [
  {
    icon: CalendarClock,
    title: "Escala x realidade",
    text: "Quem chegou, quem atrasou e quem faltou, comparado com a escala do dia.",
  },
  {
    icon: Coffee,
    title: "Intervalos e cobertura",
    text: "Pausas no horário certo e nenhum posto descoberto.",
  },
  {
    icon: MonitorSmartphone,
    title: "Frente de caixa",
    text: "Sangrias, trocas de caixa e PDVs acompanhados por filial.",
  },
  {
    icon: History,
    title: "Tudo registrado",
    text: "Cada ação fica no histórico com nome e horário de quem fez.",
  },
]

function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="relative flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-2xl bg-[color:var(--primary)] text-[color:var(--primary-foreground)] shadow-sm">
        <Activity className="size-5" />
      </div>
      <div>
        <div className={inverse ? "font-semibold text-white" : "font-semibold"}>Unyx Enterprise</div>
        <div
          className={
            inverse
              ? "text-sm text-[color:var(--nav-text-muted)]"
              : "text-sm text-[color:var(--text-muted)]"
          }
        >
          Unyx Ops
        </div>
      </div>
    </div>
  )
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  hint?: string
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          minLength={6}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          className="pr-10"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-full text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          title={visible ? "Ocultar senha" : "Mostrar senha"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {hint ? <p className="text-xs text-[color:var(--text-muted)]">{hint}</p> : null}
    </div>
  )
}
