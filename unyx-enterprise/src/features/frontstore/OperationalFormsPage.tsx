import { useMemo, useState } from "react"
import { CheckCircle2, Clock3, FileText, Plus, Users } from "lucide-react"

import { useAuth } from "@/app/providers/auth-context"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MetricGrid, ViewTabs } from "@/features/erp/ui"
import { localDateKey } from "@/features/operational/utils"
import {
  useOperationalFormResponses,
  useOperationalForms,
  useUpdateOperationalForm,
} from "@/hooks/useUnyxData"
import { useAppStore } from "@/store/useAppStore"
import type { OperationalForm } from "@/types/domain"
import { FormBuilderDialog } from "./FormBuilderDialog"
import { FormModelsList } from "./FormModelsList"
import { FormRespondPanel } from "./FormRespondPanel"
import { FormResponsesList } from "./FormResponsesList"
import { formPermissions } from "./formUtils"
import { useFormResponseDrafts } from "./useFormResponseDrafts"

type FormView = "respond" | "models" | "responses"

function timeLabel(value: string | null) {
  if (!value) return "--:--"
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

export function OperationalFormsPage() {
  const { profile } = useAuth()
  // Rascunhos são por usuário: remonta tudo se outra pessoa entrar no mesmo navegador.
  return <OperationalFormsContent key={profile?.id ?? "anon"} />
}

function OperationalFormsContent() {
  const { profile } = useAuth()
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const forms = useOperationalForms()
  const responses = useOperationalFormResponses()
  const updateForm = useUpdateOperationalForm()
  const drafts = useFormResponseDrafts(profile?.id ?? "anon")
  const permissions = useMemo(() => formPermissions(profile ?? null), [profile])

  const [view, setView] = useState<FormView>("respond")
  const [builder, setBuilder] = useState<{ key: number; editing: OperationalForm | null } | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<OperationalForm | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  const formRows = useMemo(() => forms.data ?? [], [forms.data])
  const responseRows = useMemo(() => responses.data ?? [], [responses.data])

  const { countByFormId, latestByFormId } = useMemo(() => {
    const counts = new Map<string, number>()
    const latest = new Map<string, string>()
    for (const response of responseRows) {
      counts.set(response.form_id, (counts.get(response.form_id) ?? 0) + 1)
      // Lista vem da mais recente para a mais antiga.
      if (!latest.has(response.form_id)) latest.set(response.form_id, response.submitted_at)
    }
    return { countByFormId: counts, latestByFormId: latest }
  }, [responseRows])

  const today = localDateKey()
  const responsesToday = responseRows.filter(
    (item) => localDateKey(new Date(item.submitted_at)) === today
  ).length
  const lastActivity = responseRows[0]?.submitted_at ?? null
  const inProgress = formRows.filter((form) => drafts.storedIds.has(form.id)).length

  function openBuilder(editing: OperationalForm | null) {
    setBuilder((current) => ({ key: (current?.key ?? 0) + 1, editing }))
  }

  function showModel(form: OperationalForm) {
    setExpandedIds((current) => new Set(current).add(form.id))
    setView("models")
  }

  function toggleExpanded(formId: string) {
    setExpandedIds((current) => {
      const next = new Set(current)
      if (next.has(formId)) next.delete(formId)
      else next.add(formId)
      return next
    })
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return
    try {
      await updateForm.mutateAsync({ formId: deactivateTarget.id, values: { active: false } })
    } catch {
      return // o erro já aparece no aviso (toast)
    }
    drafts.discard(deactivateTarget.id)
    setDeactivateTarget(null)
  }

  const deactivateCount = deactivateTarget ? countByFormId.get(deactivateTarget.id) ?? 0 : 0

  return (
    <>
      <PageHeader
        large
        title="Formulários"
        description="Colete informações, auditorias e registros de forma simples e eficiente."
        action={
          permissions.canCreate ? (
            <Button onClick={() => openBuilder(null)}>
              <Plus className="size-4" />
              Novo formulário
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-4 p-4 sm:p-6">
        <MetricGrid
          metrics={[
            {
              title: "Formulários ativos",
              value: formRows.length,
              detail: "Disponíveis no escopo",
              icon: <FileText />,
            },
            {
              title: "Respostas hoje",
              value: responsesToday,
              detail: "Enviadas no dia atual",
              icon: <CheckCircle2 />,
            },
            {
              title: "Rascunhos",
              value: inProgress,
              detail: "Salvos por você neste dispositivo",
              icon: <Clock3 />,
            },
            {
              title: "Última atividade",
              value: timeLabel(lastActivity),
              detail: lastActivity
                ? new Date(lastActivity).toLocaleDateString("pt-BR")
                : "Sem respostas registradas",
              icon: <Users />,
            },
          ]}
        />

        <ViewTabs<FormView>
          value={view}
          onChange={setView}
          tabs={[
            { key: "respond", label: "Responder" },
            { key: "models", label: `Modelos (${formRows.length})` },
            { key: "responses", label: `Respostas (${responseRows.length})` },
          ]}
        />

        {forms.isLoading || responses.isLoading ? (
          <StateBlock type="loading" title="Carregando formulários" />
        ) : forms.isError ? (
          <StateBlock type="error" title="Erro ao carregar formulários" description={forms.error.message} />
        ) : responses.isError ? (
          <StateBlock type="error" title="Erro ao carregar respostas" description={responses.error.message} />
        ) : view === "respond" ? (
          <FormRespondPanel
            forms={formRows}
            responsesByFormId={countByFormId}
            latestByFormId={latestByFormId}
            drafts={drafts}
            branchId={selectedBranchId ?? null}
            canManage={permissions.canManage}
            onEdit={openBuilder}
            onShowModel={showModel}
          />
        ) : view === "models" ? (
          <FormModelsList
            forms={formRows}
            responsesByFormId={countByFormId}
            expandedIds={expandedIds}
            onToggle={toggleExpanded}
            canManage={permissions.canManage}
            onEdit={openBuilder}
            onDeactivate={setDeactivateTarget}
          />
        ) : (
          <FormResponsesList responses={responseRows} forms={formRows} />
        )}
      </div>

      {builder ? (
        <FormBuilderDialog
          key={builder.key}
          open
          onOpenChange={(open) => {
            if (!open) setBuilder(null)
          }}
          editing={builder.editing}
          defaultBranchId={selectedBranchId ?? null}
          permissions={permissions}
        />
      ) : null}

      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desativar formulário</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            "{deactivateTarget?.title}" deixa de aparecer para preenchimento.
            {deactivateCount === 1
              ? " A resposta já enviada continua na aba Respostas."
              : deactivateCount > 1
                ? ` As ${deactivateCount} respostas já enviadas continuam na aba Respostas.`
                : ""}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateTarget(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={updateForm.isPending} onClick={() => void confirmDeactivate()}>
              {updateForm.isPending ? "Desativando..." : "Desativar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
