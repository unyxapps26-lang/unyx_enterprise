import { useState } from "react"
import type { FormEvent } from "react"
import { KeyRound, Lock, User } from "lucide-react"

import { useAuth } from "@/app/providers/auth-context"
import { roleLabel } from "@/app/layout/navConfig"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { useBranches, useUpdateCurrentUserPassword, useUpdateCurrentUserProfile } from "@/hooks/useUnyxData"
import { verifyCurrentPassword } from "@/services/settingsApi"

import { Field, FormError, SectionCard } from "../erp/ui"

/** Dados de quem está logado: nome, e-mail, filial padrão e senha. Vale para todos os papéis. */
export function ProfilePage() {
  const { profile } = useAuth()
  const branches = useBranches()
  const updateProfile = useUpdateCurrentUserProfile()
  const updatePassword = useUpdateCurrentUserPassword()
  const [form, setForm] = useState({
    name: profile?.name ?? "",
    email: profile?.email ?? "",
    branch_id: profile?.branch_id ?? "",
  })
  const [profileError, setProfileError] = useState<string | null>(null)
  const [pwd, setPwd] = useState({ current: "", next: "", confirmation: "" })
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  if (!profile) {
    return (
      <div className="p-6">
        <StateBlock title="Perfil não encontrado" />
      </div>
    )
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileError(null)
    if (!form.name.trim()) return setProfileError("Informe seu nome.")
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setProfileError("Informe um e-mail válido.")
    try {
      await updateProfile.mutateAsync({ name: form.name.trim(), email: form.email.trim(), branch_id: form.branch_id || null })
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Não foi possível salvar.")
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPwdError(null)
    if (!pwd.current) return setPwdError("Informe a senha atual.")
    if (pwd.next.length < 8) return setPwdError("A nova senha precisa ter pelo menos 8 caracteres.")
    if (pwd.next !== pwd.confirmation) return setPwdError("A confirmação não confere com a nova senha.")
    if (pwd.next === pwd.current) return setPwdError("A nova senha precisa ser diferente da atual.")
    setChecking(true)
    try {
      await verifyCurrentPassword(profile!.email, pwd.current)
      await updatePassword.mutateAsync(pwd.next)
      setPwd({ current: "", next: "", confirmation: "" })
    } catch (error) {
      setPwdError(error instanceof Error ? error.message : "Não foi possível trocar a senha.")
    } finally {
      setChecking(false)
    }
  }

  const canChooseBranch = profile.role === "owner" || profile.role === "admin"
  const branchName =(branches.data ?? []).find((b) => b.id === profile.branch_id)?.name ?? "Sem filial padrão"

  return (
    <>
      <PageHeader large title="Meu perfil" description="Seus dados de acesso, filial padrão e senha." />
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full border px-3 py-1">{roleLabel[profile.role]}</span>
          <span className="rounded-full border px-3 py-1">{profile.active ? "Ativo" : "Inativo"}</span>
          <span className="rounded-full border px-3 py-1">Filial: {branchName}</span>
        </div>

        <SectionCard title="Dados pessoais">
          <form className="space-y-4" onSubmit={(e) => void saveProfile(e)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome">
                <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </Field>
              <Field label="E-mail de login">
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">Trocar o e-mail envia uma confirmação para o endereço novo.</p>
            {canChooseBranch ? (
              <Field label="Filial padrão">
                <Select
                  value={form.branch_id}
                  onValueChange={(value) => setForm((f) => ({ ...f, branch_id: value }))}
                  options={[{ value: "", label: "Sem filial padrão" }, ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
                />
              </Field>
            ) : (
              <p className="text-xs text-muted-foreground">Sua filial é definida pelo gestor da empresa.</p>
            )}
            <FormError message={profileError} />
            <Button type="submit" disabled={updateProfile.isPending}>
              <User className="size-4" />
              {updateProfile.isPending ? "Salvando..." : "Salvar dados"}
            </Button>
          </form>
        </SectionCard>

        <SectionCard title="Senha">
          <form className="space-y-4" onSubmit={(e) => void savePassword(e)}>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-4" />
              Para sua segurança, confirme a senha atual antes de trocar.
            </p>
            <Field label="Senha atual">
              <Input type="password" autoComplete="current-password" value={pwd.current} onChange={(e) => setPwd((p) => ({ ...p, current: e.target.value }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nova senha (mín. 8 caracteres)">
                <Input type="password" autoComplete="new-password" value={pwd.next} onChange={(e) => setPwd((p) => ({ ...p, next: e.target.value }))} />
              </Field>
              <Field label="Confirmar nova senha">
                <Input type="password" autoComplete="new-password" value={pwd.confirmation} onChange={(e) => setPwd((p) => ({ ...p, confirmation: e.target.value }))} />
              </Field>
            </div>
            <FormError message={pwdError} />
            <Button type="submit" variant="outline" disabled={checking || updatePassword.isPending}>
              <KeyRound className="size-4" />
              {checking || updatePassword.isPending ? "Trocando..." : "Trocar senha"}
            </Button>
          </form>
        </SectionCard>
      </div>
    </>
  )
}
