import { useMemo, useState } from "react"
import { ClipboardCheck, Coffee, FileSpreadsheet, History, MonitorSmartphone } from "lucide-react"

import { actionLabels, entityLabels, labelFor } from "@/features/audit/auditDetails"
import { MetricGrid } from "@/features/erp/ui"
import { breakTypeLabel, label } from "@/features/reports/labels"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { dayOf, groupRows, hours, minutesBetween, percent } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { formatDateTimeBR } from "@/lib/format"
import {
  listReportAllocations,
  listReportAuditLogs,
  listReportBreaks,
  listReportChecklistRuns,
  listReportFormResponses,
} from "@/services/reportsApi"

// Tolerâncias para não marcar diferença de 1 ou 2 minutos.
const LATE_EXIT_MIN = 5
const OVERTIME_MIN = 2

export default function OperationsReport({ period }: { period: ReportPeriod }) {
  const breaks = useReportQuery("breaks", period, listReportBreaks)
  const allocations = useReportQuery("allocations", period, listReportAllocations)
  const checklists = useReportQuery("checklist-runs", period, listReportChecklistRuns)
  const forms = useReportQuery("form-responses", period, listReportFormResponses)
  const audit = useReportQuery("audit-logs", period, listReportAuditLogs)
  // Momento de referência para alocações ainda abertas e checklists vencidos.
  const [now] = useState(() => Date.now())

  const data = useMemo(() => {
    // ---- Intervalos
    const breakRows = (breaks.data ?? [])
      .filter((row) => row.status !== "cancelado")
      .map((row) => {
        const planned = minutesBetween(row.planned_start, row.planned_end) ?? 0
        const lateExit = minutesBetween(row.planned_start, row.actual_start)
        const taken = minutesBetween(row.actual_start, row.actual_end)
        const overtime = taken == null ? null : taken - planned
        return { ...row, planned, lateExit, taken, overtime }
      })
    const breakByEmployee = groupRows(
      breakRows,
      (row) => row.employee_id,
      (row) => ({
        id: row.employee_id,
        name: row.employees?.name ?? "Colaborador",
        sector: row.employees?.sectors?.name ?? "",
        count: 0,
        done: 0,
        lateExits: 0,
        overtimes: 0,
        overtimeMinutes: 0,
        notTaken: 0,
      }),
      (acc, row) => {
        acc.count += 1
        if (row.taken != null) acc.done += 1
        if (row.lateExit != null && row.lateExit > LATE_EXIT_MIN) acc.lateExits += 1
        if (row.overtime != null && row.overtime > OVERTIME_MIN) {
          acc.overtimes += 1
          acc.overtimeMinutes += row.overtime
        }
        if (!row.actual_start && new Date(row.planned_end).getTime() < now) acc.notTaken += 1
      }
    ).sort((a, b) => b.overtimeMinutes - a.overtimeMinutes || b.lateExits - a.lateExits)
    const breakIssues = breakRows
      .filter((row) => (row.lateExit != null && row.lateExit > LATE_EXIT_MIN) || (row.overtime != null && row.overtime > OVERTIME_MIN))
      .sort((a, b) => b.planned_start.localeCompare(a.planned_start))

    // ---- Ocupação de postos (alocações abertas contam até agora)
    const allocationRows = (allocations.data ?? []).map((row) => {
      const end = row.ended_at ? new Date(row.ended_at).getTime() : now
      return { ...row, minutes: Math.max(0, (end - new Date(row.started_at).getTime()) / 60_000) }
    })
    const byEmployeePost = groupRows(
      allocationRows,
      (row) => `${row.employee_id}|${row.post_id}`,
      (row) => ({
        key: `${row.employee_id}|${row.post_id}`,
        employee: row.employees?.name ?? "Colaborador",
        post: row.operational_posts?.name ?? "Posto",
        count: 0,
        minutes: 0,
      }),
      (acc, row) => {
        acc.count += 1
        acc.minutes += row.minutes
      }
    ).sort((a, b) => a.employee.localeCompare(b.employee) || b.minutes - a.minutes)
    const byPost = groupRows(
      allocationRows,
      (row) => row.post_id,
      (row) => ({ id: row.post_id, post: row.operational_posts?.name ?? "Posto", count: 0, minutes: 0, people: new Set<string>(), uncovered: 0 }),
      (acc, row) => {
        acc.count += 1
        acc.minutes += row.minutes
        acc.people.add(row.employee_id)
        if (row.status === "sem_cobertura") acc.uncovered += 1
      }
    ).sort((a, b) => b.minutes - a.minutes)
    // Trocas: mais de uma alocação da mesma pessoa no mesmo dia.
    const perDay = new Map<string, number>()
    for (const row of allocationRows) {
      const key = `${row.employee_id}|${dayOf(row.started_at)}`
      perDay.set(key, (perDay.get(key) ?? 0) + 1)
    }
    const transfers = Array.from(perDay.values()).reduce((sum, count) => sum + Math.max(0, count - 1), 0)

    // ---- Checklists
    const runs = (checklists.data ?? []).map((run) => {
      const due = run.due_at ? new Date(run.due_at).getTime() : null
      const doneAt = run.completed_at ? new Date(run.completed_at).getTime() : null
      const late = due != null && ((doneAt != null && doneAt > due) || (doneAt == null && due < now))
      return { ...run, late }
    })
    const byProcedure = groupRows(
      runs,
      (run) => run.procedure_id,
      (run) => ({
        id: run.procedure_id,
        title: run.checklist_procedures?.title ?? "Checklist",
        count: 0,
        completed: 0,
        open: 0,
        late: 0,
        approved: 0,
        rejected: 0,
        pending: 0,
      }),
      (acc, run) => {
        acc.count += 1
        if (run.status === "completed") acc.completed += 1
        else acc.open += 1
        if (run.late) acc.late += 1
        if (run.approval_status === "approved") acc.approved += 1
        if (run.approval_status === "rejected") acc.rejected += 1
        if (run.approval_status === "pending") acc.pending += 1
      }
    ).sort((a, b) => b.count - a.count)
    const byBranch = groupRows(
      runs,
      (run) => run.branch_id ?? "",
      (run) => ({ id: run.branch_id ?? "", name: run.branches?.name ?? "Sem filial", count: 0, completed: 0, late: 0, rejected: 0 }),
      (acc, run) => {
        acc.count += 1
        if (run.status === "completed") acc.completed += 1
        if (run.late) acc.late += 1
        if (run.approval_status === "rejected") acc.rejected += 1
      }
    ).sort((a, b) => b.count - a.count)

    // ---- Formulários
    const responses = forms.data ?? []
    const byForm = groupRows(
      responses,
      (row) => `${row.form_id}|${row.user_id ?? ""}`,
      (row) => ({
        key: `${row.form_id}|${row.user_id ?? ""}`,
        form: row.operational_forms?.title ?? "Formulário",
        user: row.user_profiles?.name ?? "—",
        branch: row.branches?.name ?? "—",
        count: 0,
        last: row.submitted_at,
      }),
      (acc, row) => {
        acc.count += 1
        if (row.submitted_at > acc.last) acc.last = row.submitted_at
      }
    ).sort((a, b) => a.form.localeCompare(b.form) || b.count - a.count)

    // ---- Log de ações
    const logs = audit.data ?? []
    const byUserAction = groupRows(
      logs,
      (row) => `${row.user_id ?? ""}|${row.action}`,
      (row) => ({
        key: `${row.user_id ?? ""}|${row.action}`,
        user: row.user_profiles?.name ?? "Sistema",
        action: labelFor(actionLabels, row.action),
        entity: labelFor(entityLabels, row.entity_type),
        count: 0,
        last: row.created_at,
      }),
      (acc, row) => {
        acc.count += 1
        if (row.created_at > acc.last) acc.last = row.created_at
      }
    ).sort((a, b) => b.count - a.count)

    return {
      breakRows,
      breakByEmployee,
      breakIssues,
      allocationRows,
      byEmployeePost,
      byPost,
      transfers,
      runs,
      byProcedure,
      byBranch,
      responses,
      byForm,
      logs,
      byUserAction,
    }
  }, [allocations.data, audit.data, breaks.data, checklists.data, forms.data, now])

  const lateExits = data.breakRows.filter((row) => row.lateExit != null && row.lateExit > LATE_EXIT_MIN).length
  const overtimes = data.breakRows.filter((row) => row.overtime != null && row.overtime > OVERTIME_MIN).length
  const runsDone = data.runs.filter((run) => run.status === "completed").length
  const runsLate = data.runs.filter((run) => run.late).length

  return (
    <ReportState queries={[breaks, allocations, checklists, forms, audit]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              {
                title: "Intervalos",
                value: `${data.breakRows.length} · ${overtimes} excedidos`,
                detail: `${lateExits} saíram mais de ${LATE_EXIT_MIN} min depois do previsto · ${overtimes} voltaram mais de ${OVERTIME_MIN} min depois`,
                icon: <Coffee />,
                tone: overtimes ? "warning" : "",
              },
              {
                title: "Alocações em postos",
                value: data.allocationRows.length,
                detail: `${data.transfers} trocas de posto no mesmo dia`,
                icon: <MonitorSmartphone />,
              },
              {
                title: "Checklists",
                value: `${runsDone}/${data.runs.length} · ${percent(runsDone, data.runs.length)}`,
                detail: `Concluídos de iniciados · ${runsLate} fora do prazo`,
                icon: <ClipboardCheck />,
                tone: runsLate ? "warning" : "",
              },
              { title: "Formulários respondidos", value: data.responses.length, detail: "Respostas enviadas no período", icon: <FileSpreadsheet /> },
              { title: "Ações registradas", value: data.logs.length, detail: "Alterações feitas pelos usuários (log de auditoria)", icon: <History /> },
            ]}
          />

          <ReportTable
            title="Intervalos por colaborador"
            filename={`intervalos_colaborador_${period.from}_${period.to}`}
            rows={data.breakByEmployee}
            rowKey={(row) => row.id}
            empty="Nenhum intervalo no período"
            footer={`Saída atrasada: mais de ${LATE_EXIT_MIN} min depois do previsto. Excedido: voltou mais de ${OVERTIME_MIN} min além do tempo previsto. Não feito: horário previsto passou sem saída registrada.`}
            columns={[
              { key: "name", label: "Colaborador", value: (row) => row.name },
              { key: "sector", label: "Setor", value: (row) => row.sector || "—" },
              { key: "count", label: "Previstos", align: "right", value: (row) => row.count },
              { key: "done", label: "Feitos", align: "right", value: (row) => row.done },
              { key: "lateExits", label: "Saída atrasada", align: "right", value: (row) => row.lateExits },
              { key: "overtimes", label: "Excedidos", align: "right", value: (row) => row.overtimes, render: (row) => (row.overtimes ? <Pill tone="warning">{row.overtimes}</Pill> : "—") },
              { key: "overtimeMinutes", label: "Tempo excedido", align: "right", value: (row) => Math.round(row.overtimeMinutes), render: (row) => (row.overtimeMinutes ? hours(row.overtimeMinutes) : "—") },
              { key: "notTaken", label: "Não feitos", align: "right", value: (row) => row.notTaken },
            ]}
          />

          <ReportTable
            title="Intervalos fora do previsto"
            filename={`intervalos_fora_${period.from}_${period.to}`}
            rows={data.breakIssues}
            rowKey={(row) => row.id}
            empty="Todos os intervalos saíram e voltaram no horário"
            columns={[
              { key: "planned", label: "Previsto", value: (row) => `${formatDateTimeBR(row.planned_start)} (${Math.round(row.planned)} min)` },
              { key: "type", label: "Tipo", value: (row) => label(breakTypeLabel, row.break_type) },
              { key: "employee", label: "Colaborador", value: (row) => row.employees?.name ?? "—" },
              { key: "post", label: "Posto", value: (row) => row.operational_posts?.name ?? "—" },
              {
                key: "lateExit",
                label: "Saída",
                align: "right",
                value: (row) => (row.lateExit == null ? "" : Math.round(row.lateExit)),
                render: (row) => (row.lateExit == null ? "—" : row.lateExit > LATE_EXIT_MIN ? <Pill tone="warning">+{Math.round(row.lateExit)} min</Pill> : "no horário"),
              },
              { key: "taken", label: "Duração real", align: "right", value: (row) => (row.taken == null ? "" : Math.round(row.taken)), render: (row) => (row.taken == null ? "—" : `${Math.round(row.taken)} min`) },
              {
                key: "overtime",
                label: "Excedeu",
                align: "right",
                value: (row) => (row.overtime == null ? "" : Math.round(row.overtime)),
                render: (row) => (row.overtime != null && row.overtime > OVERTIME_MIN ? <Pill tone="danger">+{Math.round(row.overtime)} min</Pill> : "—"),
              },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Ocupação por posto"
              filename={`ocupacao_posto_${period.from}_${period.to}`}
              rows={data.byPost}
              rowKey={(row) => row.id}
              empty="Nenhuma alocação no período"
              columns={[
                { key: "post", label: "Posto", value: (row) => row.post },
                { key: "count", label: "Alocações", align: "right", value: (row) => row.count },
                { key: "people", label: "Pessoas", align: "right", value: (row) => row.people.size },
                { key: "minutes", label: "Horas ocupado", align: "right", value: (row) => Number((row.minutes / 60).toFixed(1)), render: (row) => hours(row.minutes) },
                { key: "uncovered", label: "Sem cobertura", align: "right", value: (row) => row.uncovered },
              ]}
            />
            <ReportTable
              title="Horas por colaborador e posto"
              filename={`horas_colaborador_posto_${period.from}_${period.to}`}
              rows={data.byEmployeePost}
              rowKey={(row) => row.key}
              empty="Nenhuma alocação no período"
              footer="Alocações ainda abertas contam até agora."
              columns={[
                { key: "employee", label: "Colaborador", value: (row) => row.employee },
                { key: "post", label: "Posto", value: (row) => row.post },
                { key: "count", label: "Alocações", align: "right", value: (row) => row.count },
                { key: "minutes", label: "Horas", align: "right", value: (row) => Number((row.minutes / 60).toFixed(1)), render: (row) => hours(row.minutes) },
              ]}
            />
          </div>

          <ReportTable
            title="Checklists por procedimento"
            filename={`checklists_procedimento_${period.from}_${period.to}`}
            rows={data.byProcedure}
            rowKey={(row) => row.id}
            empty="Nenhum checklist iniciado no período"
            footer="Fora do prazo: concluído depois do horário limite ou ainda aberto com o horário vencido."
            columns={[
              { key: "title", label: "Procedimento", value: (row) => row.title },
              { key: "count", label: "Iniciados", align: "right", value: (row) => row.count },
              { key: "completed", label: "Concluídos", align: "right", value: (row) => row.completed },
              { key: "open", label: "Em andamento", align: "right", value: (row) => row.open },
              { key: "late", label: "Fora do prazo", align: "right", value: (row) => row.late, render: (row) => (row.late ? <Pill tone="warning">{row.late}</Pill> : "—") },
              { key: "approved", label: "Aprovados", align: "right", value: (row) => row.approved },
              { key: "rejected", label: "Reprovados", align: "right", value: (row) => row.rejected, render: (row) => (row.rejected ? <Pill tone="danger">{row.rejected}</Pill> : "—") },
              { key: "pending", label: "Aguardando aprovação", align: "right", value: (row) => row.pending },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Checklists por filial"
              filename={`checklists_filial_${period.from}_${period.to}`}
              rows={data.byBranch}
              rowKey={(row) => row.id}
              empty="Nenhum checklist iniciado no período"
              columns={[
                { key: "name", label: "Filial", value: (row) => row.name },
                { key: "count", label: "Iniciados", align: "right", value: (row) => row.count },
                { key: "completed", label: "Concluídos", align: "right", value: (row) => `${row.completed} (${percent(row.completed, row.count)})` },
                { key: "late", label: "Fora do prazo", align: "right", value: (row) => row.late },
                { key: "rejected", label: "Reprovados", align: "right", value: (row) => row.rejected },
              ]}
            />
            <ReportTable
              title="Respostas de formulários"
              filename={`respostas_formularios_${period.from}_${period.to}`}
              rows={data.byForm}
              rowKey={(row) => row.key}
              empty="Nenhuma resposta no período"
              footer="O conteúdo das respostas fica na tela Formulários, aba Respostas."
              columns={[
                { key: "form", label: "Formulário", value: (row) => row.form },
                { key: "user", label: "Respondido por", value: (row) => row.user },
                { key: "branch", label: "Filial", value: (row) => row.branch },
                { key: "count", label: "Respostas", align: "right", value: (row) => row.count },
                { key: "last", label: "Última", value: (row) => formatDateTimeBR(row.last) },
              ]}
            />
          </div>

          <ReportTable
            title="Ações dos usuários"
            filename={`acoes_usuarios_${period.from}_${period.to}`}
            rows={data.byUserAction}
            rowKey={(row) => row.key}
            empty="Nenhuma ação registrada no período"
            footer="Resumo do log de auditoria. O detalhe de cada alteração fica na tela Auditoria."
            columns={[
              { key: "user", label: "Usuário", value: (row) => row.user },
              { key: "action", label: "Ação", value: (row) => row.action },
              { key: "entity", label: "Onde", value: (row) => row.entity },
              { key: "count", label: "Vezes", align: "right", value: (row) => row.count },
              { key: "last", label: "Última vez", value: (row) => formatDateTimeBR(row.last) },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
