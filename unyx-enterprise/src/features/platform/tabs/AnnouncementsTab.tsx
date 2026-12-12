import { useState } from "react"
import type { FormEvent } from "react"
import { Megaphone, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { useConfirmDialog } from "@/components/shared/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FormError, SectionCard, textareaClass } from "@/features/erp/ui"
import { Pill } from "@/features/reports/reportKit"
import { useAnnouncements, useDeleteAnnouncement, useSaveAnnouncement } from "@/hooks/usePlatform"
import { formatDateTimeBR } from "@/lib/format"
import type { Announcement, AnnouncementAudience, AnnouncementInput, AnnouncementLevel } from "@/services/platformApi"

import {
  announcementAudienceLabel,
  announcementLevelLabel,
  announcementState,
  announcementStateLabel,
  announcementStateTone,
  fromLocalInput,
  toLocalInput,
} from "../platformLabels"
import { AnnouncementCard } from "../AnnouncementsBanner"

type FormState = {
  title: string
  body: string
  level: AnnouncementLevel
  audience: AnnouncementAudience
  starts_at: string
  ends_at: string
  active: boolean
}

function emptyForm(): FormState {
  return {
    title: "",
    body: "",
    level: "info",
    audience: "all",
    starts_at: toLocalInput(new Date().toISOString()),
    ends_at: "",
    active: true,
  }
}

function formFrom(a: Announcement): FormState {
  return {
    title: a.title,
    body: a.body,
    level: a.level,
    audience: a.audience,
    starts_at: toLocalInput(a.starts_at),
    ends_at: toLocalInput(a.ends_at),
    active: a.active,
  }
}

const levelOptions = (Object.keys(announcementLevelLabel) as AnnouncementLevel[]).map((value) => ({
  value,
  label: announcementLevelLabel[value],
}))
const audienceOptions = (Object.keys(announcementAudienceLabel) as AnnouncementAudience[]).map((value) => ({
  value,
  label: announcementAudienceLabel[value],
}))

function AnnouncementDialog({
  editing,
  onClose,
}: {
  editing: Announcement | "new" | null
  onClose: () => void
}) {
  const save = useSaveAnnouncement()
  const [form, setForm] = useState<FormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [openedFor, setOpenedFor] = useState<Announcement | "new" | null>(null)

  if (editing !== openedFor) {
    setOpenedFor(editing)
    setError(null)
    setForm(editing && editing !== "new" ? formFrom(editing) : emptyForm())
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = form.title.trim()
    const body = form.body.trim()
    const startsAt = fromLocalInput(form.starts_at)
    const endsAt = fromLocalInput(form.ends_at)
    if (!title) return setError("Informe o título.")
    if (!body) return setError("Escreva a mensagem.")
    if (!startsAt) return setError("Informe quando o comunicado começa.")
    if (endsAt && endsAt <= startsAt) return setError("O fim precisa ser depois do início.")

    const input: AnnouncementInput & { id?: string } = {
      title,
      body,
      level: form.level,
      audience: form.audience,
      starts_at: startsAt,
      ends_at: endsAt,
      active: form.active,
    }
    if (editing && editing !== "new") input.id = editing.id
    save.mutate(input, { onSuccess: onClose })
  }

  const preview: Announcement = {
    id: "preview",
    title: form.title || "Título do comunicado",
    body: form.body || "A mensagem aparece aqui.",
    level: form.level,
    audience: form.audience,
    starts_at: new Date().toISOString(),
    ends_at: null,
    active: true,
    created_at: "",
    updated_at: "",
  }

  return (
    <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "Novo comunicado" : "Editar comunicado"}</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <Field label="Título">
            <Input maxLength={120} value={form.title} onChange={(event) => set("title", event.target.value)} />
          </Field>
          <Field label="Mensagem">
            <textarea
              className={textareaClass}
              maxLength={1000}
              rows={4}
              value={form.body}
              onChange={(event) => set("body", event.target.value)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo">
              <Select
                aria-label="Tipo"
                value={form.level}
                onValueChange={(value) => set("level", value as AnnouncementLevel)}
                options={levelOptions}
              />
            </Field>
            <Field label="Quem vê">
              <Select
                aria-label="Quem vê"
                value={form.audience}
                onValueChange={(value) => set("audience", value as AnnouncementAudience)}
                options={audienceOptions}
              />
            </Field>
            <Field label="Começa em">
              <Input type="datetime-local" value={form.starts_at} onChange={(event) => set("starts_at", event.target.value)} />
            </Field>
            <Field label="Termina em (opcional)">
              <Input type="datetime-local" value={form.ends_at} onChange={(event) => set("ends_at", event.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.active} onChange={(event) => set("active", event.target.checked)} />
            Publicado (desmarque para salvar pausado)
          </label>
          <p className="text-xs text-muted-foreground">
            “Urgente” não pode ser dispensado pelo cliente: fica na tela até terminar ou ser pausado.
          </p>
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Prévia</div>
            <AnnouncementCard announcement={preview} />
          </div>
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AnnouncementsTab() {
  const announcements = useAnnouncements()
  const save = useSaveAnnouncement()
  const remove = useDeleteAnnouncement()
  const { confirm, confirmDialog } = useConfirmDialog()
  const [editing, setEditing] = useState<Announcement | "new" | null>(null)

  const list = announcements.data ?? []

  function toggle(a: Announcement) {
    const { title, body, level, audience, starts_at, ends_at } = a
    save.mutate({ id: a.id, title, body, level, audience, starts_at, ends_at, active: !a.active })
  }

  async function askDelete(a: Announcement) {
    const ok = await confirm({
      title: "Excluir comunicado?",
      description: `“${a.title}” some da tela de todos os clientes.`,
      confirmLabel: "Excluir",
      destructive: true,
    })
    if (ok) remove.mutate(a.id)
  }

  return (
    <SectionCard
      title="Comunicados para os clientes"
      footer="Aparecem numa faixa no topo do app das empresas clientes, no período escolhido."
      actions={
        <Button type="button" size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-3.5" />
          Novo comunicado
        </Button>
      }
    >
      {announcements.isLoading ? (
        <StateBlock type="loading" title="Carregando comunicados" />
      ) : announcements.isError ? (
        <StateBlock type="error" title="Erro ao carregar" description={announcements.error.message} />
      ) : list.length === 0 ? (
        <StateBlock
          title="Nenhum comunicado"
          description="Use para avisar manutenção, novidades ou mudanças de preço."
        />
      ) : (
        <ul className="divide-y">
          {list.map((a) => {
            const state = announcementState(a)
            return (
              <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                <Megaphone className="mt-0.5 hidden size-4 shrink-0 text-muted-foreground sm:block" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.title}</span>
                    <Pill tone={announcementStateTone[state]}>{announcementStateLabel[state]}</Pill>
                    <Pill tone={a.level === "critical" ? "danger" : a.level === "warning" ? "warning" : "neutral"}>
                      {announcementLevelLabel[a.level]}
                    </Pill>
                  </div>
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{a.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {announcementAudienceLabel[a.audience]} · de {formatDateTimeBR(a.starts_at)}
                    {a.ends_at ? ` até ${formatDateTimeBR(a.ends_at)}` : " sem data para terminar"}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => toggle(a)}>
                    {a.active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    {a.active ? "Pausar" : "Publicar"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" aria-label="Editar" onClick={() => setEditing(a)}>
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Excluir"
                    disabled={remove.isPending}
                    onClick={() => void askDelete(a)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <AnnouncementDialog editing={editing} onClose={() => setEditing(null)} />
      {confirmDialog}
    </SectionCard>
  )
}
