import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Plus } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { DataTable, Field, FormError, SectionCard, cellClass, rowClass } from "@/features/erp/ui"
import { Pill } from "@/features/reports/reportKit"
import { useImoAssessments, useStartAssessment } from "@/hooks/useImo"
import { useBranches } from "@/hooks/useUnyxData"
import { branchDisplayLabel } from "@/lib/branchLabels"
import { formatDateBR } from "@/lib/format"
import type { ImoAssessment } from "@/services/imoApi"

import { classificationLabel, classificationTone, formatScore } from "./imoLabels"
import { useBranchName, useCanManageBranch, useImoBranch } from "./imoScope"

function NewAssessmentDialog({ open, onClose, defaultBranch }: { open: boolean; onClose: () => void; defaultBranch: string | null }) {
  const navigate = useNavigate()
  const start = useStartAssessment()
  const canManage = useCanManageBranch()
  const { data: branches = [] } = useBranches()
  const allowed = branches.filter((b) => b.active !== false && canManage(b.id))
  const [branchId, setBranchId] = useState(defaultBranch ?? "")
  const [kind, setKind] = useState<ImoAssessment["kind"]>("diagnostic")
  const [title, setTitle] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setBranchId(defaultBranch ?? (allowed.length === 1 ? allowed[0].id : ""))
      setKind("diagnostic")
      setTitle("")
      setError(null)
    }
  }

  function submit() {
    if (!branchId) return setError("Escolha a filial avaliada.")
    start.mutate(
      { branchId, kind, title },
      { onSuccess: (id) => { onClose(); void navigate(`/app/imo/avaliacoes/${id}`) } }
    )
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova avaliação</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Filial">
            <Select
              aria-label="Filial avaliada"
              placeholder="Escolha a filial"
              value={branchId}
              onValueChange={setBranchId}
              options={allowed.map((b) => ({ value: b.id, label: branchDisplayLabel(b, branches) }))}
            />
          </Field>
          <Field label="Tipo">
            <Select
              aria-label="Tipo de avaliação"
              value={kind}
              onValueChange={(v) => setKind(v as ImoAssessment["kind"])}
              options={[
                { value: "diagnostic", label: "Diagnóstico (situação atual)" },
                { value: "audit", label: "Auditoria operacional (confere evidências)" },
              ]}
            />
          </Field>
          <Field label="Título (opcional)">
            <Input maxLength={120} placeholder="Ex.: Diagnóstico de dezembro" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">
            A avaliação usa a versão atual da matriz do seu segmento e fica presa a ela, mesmo que a matriz mude depois.
          </p>
          <FormError message={error} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" disabled={start.isPending} onClick={submit}>
            {start.isPending ? "Iniciando..." : "Iniciar avaliação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AssessmentsTab() {
  const navigate = useNavigate()
  const { branchId } = useImoBranch()
  const assessments = useImoAssessments(branchId)
  const branchName = useBranchName()
  const canManage = useCanManageBranch()
  const { data: branches = [] } = useBranches()
  const [creating, setCreating] = useState(false)
  const list = assessments.data ?? []
  const canCreate = branchId ? canManage(branchId) : branches.some((b) => canManage(b.id))

  return (
    <SectionCard
      title="Avaliações"
      footer="Diagnóstico mostra a situação atual; a auditoria confere evidências e registros."
      actions={
        canCreate ? (
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" />
            Nova avaliação
          </Button>
        ) : null
      }
    >
      {assessments.isLoading ? (
        <StateBlock type="loading" title="Carregando avaliações" />
      ) : assessments.isError ? (
        <StateBlock type="error" title="Erro ao carregar" description={assessments.error.message} />
      ) : list.length === 0 ? (
        <StateBlock title="Nenhuma avaliação ainda" description="Comece pelo diagnóstico da filial para ter a primeira visão operacional." />
      ) : (
        <DataTable head={["Avaliação", "Filial", "Situação", "Nota", "Críticos"]}>
          {list.map((a) => (
            <tr key={a.id} className={`${rowClass} cursor-pointer`} onClick={() => void navigate(`/app/imo/avaliacoes/${a.id}`)}>
              <td className={cellClass}>
                <div className="font-medium">{a.title}</div>
                <div className="text-xs text-muted-foreground">
                  {a.kind === "audit" ? "Auditoria" : "Diagnóstico"} · {formatDateBR(a.started_at)}
                  {a.matrix ? ` · matriz v${a.matrix.version}` : ""}
                </div>
              </td>
              <td className={cellClass}>{branchName(a.branch_id)}</td>
              <td className={cellClass}>
                <Pill tone={a.status === "completed" ? "success" : "warning"}>{a.status === "completed" ? "Concluída" : "Em andamento"}</Pill>
              </td>
              <td className={cellClass}>
                {a.status === "completed" ? (
                  <span className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{formatScore(a.structural_score)}</span>
                    {a.classification ? <Pill tone={classificationTone[a.classification]}>{classificationLabel[a.classification]}</Pill> : null}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td className={cellClass}>
                {a.status === "completed" ? (
                  <Pill tone={(a.critical_count ?? 0) > 0 ? "danger" : "success"}>{a.critical_count ?? 0}</Pill>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <NewAssessmentDialog open={creating} onClose={() => setCreating(false)} defaultBranch={branchId} />
    </SectionCard>
  )
}
