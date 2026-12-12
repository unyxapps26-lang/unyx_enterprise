import { Link } from "react-router-dom"
import { AlertTriangle, ClipboardCheck, Gauge, ListTodo, ShieldAlert } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { DataTable, MetricGrid, SectionCard, cellClass, rowClass } from "@/features/erp/ui"
import { localDateKey } from "@/features/operational/utils/operationalCalculations"
import { Pill } from "@/features/reports/reportKit"
import { useImoActions, useImoAssessments } from "@/hooks/useImo"
import { formatDateBR } from "@/lib/format"
import type { ImoAssessment } from "@/services/imoApi"

import {
  classificationLabel,
  classificationTone,
  DIMENSION_ORDER,
  dimensionLabel,
  formatScore,
  isActionOpen,
  isActionOverdue,
  priorityLabel,
  statusLabel,
} from "./imoLabels"
import { useBranchName, useImoBranch } from "./imoScope"
import { ScoreBars } from "./imoShared"

/** Última avaliação concluída de cada filial (a lista vem da mais nova para a mais antiga). */
function latestByBranch(list: ImoAssessment[]) {
  const seen = new Map<string, ImoAssessment>()
  for (const a of list) if (a.status === "completed" && !seen.has(a.branch_id)) seen.set(a.branch_id, a)
  return [...seen.values()]
}

export function ImoDashboard() {
  const { branchId } = useImoBranch()
  const assessments = useImoAssessments(branchId)
  const actions = useImoActions(branchId)
  const branchName = useBranchName()
  const today = localDateKey()

  if (assessments.isLoading) return <StateBlock type="loading" title="Carregando painel" />
  if (assessments.isError) return <StateBlock type="error" title="Erro ao carregar" description={assessments.error.message} />

  const all = assessments.data ?? []
  const latest = latestByBranch(all)
  const inProgress = all.filter((a) => a.status === "in_progress")
  const openActions = (actions.data ?? []).filter(isActionOpen)
  const overdue = openActions.filter((a) => isActionOverdue(a, today))

  if (latest.length === 0) {
    return (
      <SectionCard title="Maturidade operacional">
        <StateBlock
          title={inProgress.length ? "Avaliação em andamento" : "Nenhuma avaliação concluída"}
          description={
            inProgress.length
              ? "Conclua a avaliação para ver o índice, as pendências críticas e a nota por dimensão."
              : "Faça o primeiro diagnóstico da filial: o app mostra o que está organizado, o que falta e o que é crítico."
          }
        />
        <div className="flex justify-center pt-2">
          <Link className="text-sm font-medium text-[color:var(--primary)] hover:underline" to={inProgress[0] ? `/app/imo/avaliacoes/${inProgress[0].id}` : "/app/imo/avaliacoes"}>
            {inProgress.length ? "Continuar avaliação" : "Ir para avaliações"}
          </Link>
        </div>
      </SectionCard>
    )
  }

  // Uma filial em foco: painel completo. Todas: comparação entre filiais.
  const focus = latest.length === 1 ? latest[0] : null
  const s = focus?.summary ?? null

  return (
    <div className="space-y-4">
      {focus && s ? (
        <>
          <MetricGrid
            metrics={[
              {
                title: "Nota de estrutura (EO)",
                value: formatScore(focus.structural_score),
                detail: `${focus.title} · concluída em ${formatDateBR(focus.completed_at)}`,
                icon: <Gauge />,
              },
              {
                title: "Classificação",
                value: focus.classification ? classificationLabel[focus.classification] : "—",
                detail: "Parâmetro inicial do plano; não é certificação.",
                icon: <ClipboardCheck />,
                tone: focus.classification && classificationTone[focus.classification] !== "neutral" ? (classificationTone[focus.classification] as "danger" | "warning" | "success") : "",
              },
              {
                title: "Pendências críticas",
                value: s.critical.length,
                detail: "Ficam visíveis independentemente da nota geral",
                icon: <ShieldAlert />,
                tone: s.critical.length > 0 ? "danger" : "success",
              },
              {
                title: "Ações em aberto",
                value: openActions.length,
                detail: overdue.length ? `${overdue.length} com prazo vencido` : "Nenhuma com prazo vencido",
                icon: <ListTodo />,
                tone: overdue.length ? "warning" : "",
              },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            A nota de desempenho (indicadores e metas) e o índice IMO completo entram na próxima fase. Por enquanto o painel mostra a
            estrutura operacional.
          </p>

          {s.critical.length > 0 ? (
            <SectionCard title="Pendências críticas">
              <ul className="divide-y">
                {s.critical.map((c) => (
                  <li key={c.requirement_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <AlertTriangle className="size-4 text-red-600 dark:text-red-400" />
                    <span className="font-mono text-[10px] text-muted-foreground">{c.code}</span>
                    <span className="min-w-0 flex-1">{c.title}</span>
                    <Pill tone="danger">{c.status ? statusLabel[c.status] : "Sem resposta"}</Pill>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Nota por dimensão">
              <ScoreBars
                rows={DIMENSION_ORDER.filter((d) => s.by_dimension[d]).map((d) => ({
                  label: dimensionLabel[d],
                  score: s.by_dimension[d]?.score ?? null,
                  hint: `${s.by_dimension[d]?.evaluated ?? 0} requisito(s) avaliado(s)`,
                }))}
              />
            </SectionCard>
            <SectionCard title="Nota por prioridade">
              <ScoreBars
                rows={(["basic", "essential", "indispensable"] as const)
                  .filter((p) => s.by_priority[p])
                  .map((p) => ({ label: priorityLabel[p], score: s.by_priority[p]?.score ?? null }))}
              />
              <p className="pt-3 text-xs text-muted-foreground">
                Pesos: básico 1, essencial 2, indispensável 3. Itens “não se aplica” não entram na conta.
              </p>
            </SectionCard>
          </div>
        </>
      ) : (
        <SectionCard title="Filiais" footer="Última avaliação concluída de cada filial. Escolha uma filial no topo para ver o painel completo.">
          <DataTable head={["Filial", "Nota", "Classificação", "Críticos", "Concluída em"]}>
            {latest.map((a) => (
              <tr key={a.id} className={rowClass}>
                <td className={`${cellClass} font-medium`}>{branchName(a.branch_id)}</td>
                <td className={`${cellClass} font-semibold tabular-nums`}>{formatScore(a.structural_score)}</td>
                <td className={cellClass}>
                  {a.classification ? <Pill tone={classificationTone[a.classification]}>{classificationLabel[a.classification]}</Pill> : "—"}
                </td>
                <td className={cellClass}>
                  <Pill tone={(a.critical_count ?? 0) > 0 ? "danger" : "success"}>{a.critical_count ?? 0}</Pill>
                </td>
                <td className={cellClass}>{formatDateBR(a.completed_at)}</td>
              </tr>
            ))}
          </DataTable>
        </SectionCard>
      )}

      <SectionCard title="Evolução" footer="Comparação entre as avaliações concluídas.">
        <DataTable head={["Avaliação", "Filial", "Nota", "Críticos"]}>
          {all
            .filter((a) => a.status === "completed")
            .map((a) => (
              <tr key={a.id} className={rowClass}>
                <td className={cellClass}>
                  <Link className="font-medium hover:underline" to={`/app/imo/avaliacoes/${a.id}`}>
                    {a.title}
                  </Link>
                  <div className="text-xs text-muted-foreground">{formatDateBR(a.completed_at)}</div>
                </td>
                <td className={cellClass}>{branchName(a.branch_id)}</td>
                <td className={`${cellClass} font-semibold tabular-nums`}>{formatScore(a.structural_score)}</td>
                <td className={cellClass}>{a.critical_count ?? 0}</td>
              </tr>
            ))}
        </DataTable>
      </SectionCard>
    </div>
  )
}
