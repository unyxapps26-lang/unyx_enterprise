import { useMemo } from "react"
import { ArrowDownToLine, TrendingDown, TrendingUp, Wallet } from "lucide-react"

import { MetricGrid } from "@/features/erp/ui"
import { floorMovementLabel, label, posMovementLabel } from "@/features/reports/labels"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, groupRows, money } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { formatDateTimeBR } from "@/lib/format"
import {
  listReportCashSessions,
  listReportFloorCashMovements,
  listReportPosCashMovements,
} from "@/services/reportsApi"
import type { CashSession } from "@/types/domain"

// Diferenças de até 1 centavo são arredondamento.
const TOLERANCE = 0.009

function operatorOf(session: CashSession) {
  return session.employees?.name ?? session.user_profiles?.name ?? "Sem operador"
}

export default function CashReport({ period }: { period: ReportPeriod }) {
  const sessions = useReportQuery("cash-sessions", period, listReportCashSessions)
  const movements = useReportQuery("pos-cash-movements", period, listReportPosCashMovements)
  const floor = useReportQuery("floor-cash-movements", period, listReportFloorCashMovements)

  const data = useMemo(() => {
    const list = sessions.data ?? []
    const closed = list.filter((session) => session.status === "closed")
    const diffOf = (session: CashSession) => Number(session.difference_amount ?? 0)
    const shortages = closed.filter((session) => diffOf(session) < -TOLERANCE)
    const overages = closed.filter((session) => diffOf(session) > TOLERANCE)

    const byOperator = groupRows(
      closed,
      operatorOf,
      (session) => ({ name: operatorOf(session), sessions: 0, shortCount: 0, shortAmount: 0, overAmount: 0, net: 0 }),
      (acc, session) => {
        const diff = diffOf(session)
        acc.sessions += 1
        acc.net += diff
        if (diff < -TOLERANCE) {
          acc.shortCount += 1
          acc.shortAmount += diff
        } else if (diff > TOLERANCE) {
          acc.overAmount += diff
        }
      }
    ).sort((a, b) => a.shortAmount - b.shortAmount)

    const sessionById = new Map(list.map((session) => [session.id, session]))
    const cashMoves = (movements.data ?? []).filter((move) => move.movement_type !== "sale_cash_in")
    const byType = groupRows(
      cashMoves,
      (move) => move.movement_type,
      (move) => ({ type: move.movement_type, count: 0, amount: 0 }),
      (acc, move) => {
        acc.count += 1
        acc.amount += Number(move.amount)
      }
    ).sort((a, b) => b.amount - a.amount)

    return {
      list: [...list].sort((a, b) => b.opened_at.localeCompare(a.opened_at)),
      closed,
      shortages,
      overages,
      byOperator,
      cashMoves: [...cashMoves].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
      byType,
      sessionById,
      floorMoves: [...(floor.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    }
  }, [floor.data, movements.data, sessions.data])

  const shortTotal = data.shortages.reduce((sum, session) => sum + Number(session.difference_amount ?? 0), 0)
  const overTotal = data.overages.reduce((sum, session) => sum + Number(session.difference_amount ?? 0), 0)
  const sangrias = data.byType.find((row) => row.type === "sangria")

  return (
    <ReportState queries={[sessions, movements, floor]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              { title: "Caixas fechados", value: data.closed.length, detail: `${data.list.length} abertos no período`, icon: <Wallet /> },
              {
                title: "Quebras (falta)",
                value: `${data.shortages.length} · ${money(shortTotal)}`,
                detail: "Caixas fechados com menos dinheiro que o esperado",
                icon: <TrendingDown />,
                tone: data.shortages.length ? "danger" : "",
              },
              {
                title: "Sobras",
                value: `${data.overages.length} · ${money(overTotal)}`,
                detail: "Caixas fechados com mais dinheiro que o esperado",
                icon: <TrendingUp />,
                tone: data.overages.length ? "warning" : "",
              },
              {
                title: "Sangrias",
                value: `${sangrias?.count ?? 0} · ${money(sangrias?.amount ?? 0)}`,
                detail: "Sangrias registradas no PDV",
                icon: <ArrowDownToLine />,
              },
            ]}
          />

          <ReportTable
            title="Diferença de caixa por operador"
            filename={`diferenca_caixa_operador_${period.from}_${period.to}`}
            rows={data.byOperator}
            rowKey={(row) => row.name}
            footer="Só caixas fechados. Diferença = valor contado no fechamento − valor esperado pelo sistema."
            columns={[
              { key: "name", label: "Operador", value: (row) => row.name },
              { key: "sessions", label: "Caixas", align: "right", value: (row) => row.sessions },
              { key: "shortCount", label: "Com falta", align: "right", value: (row) => row.shortCount },
              { key: "shortAmount", label: "Total em falta", align: "right", value: (row) => csvMoney(row.shortAmount), render: (row) => money(row.shortAmount) },
              { key: "overAmount", label: "Total em sobra", align: "right", value: (row) => csvMoney(row.overAmount), render: (row) => money(row.overAmount) },
              {
                key: "net",
                label: "Saldo",
                align: "right",
                value: (row) => csvMoney(row.net),
                render: (row) => (
                  <span className={row.net < -TOLERANCE ? "text-red-700 dark:text-red-300" : undefined}>{money(row.net)}</span>
                ),
              },
            ]}
          />

          <ReportTable
            title="Fechamentos de caixa"
            filename={`fechamentos_caixa_${period.from}_${period.to}`}
            rows={data.list}
            rowKey={(row) => row.id}
            columns={[
              { key: "opened_at", label: "Aberto em", value: (row) => formatDateTimeBR(row.opened_at) },
              { key: "closed_at", label: "Fechado em", value: (row) => (row.closed_at ? formatDateTimeBR(row.closed_at) : "—") },
              { key: "register", label: "Caixa", value: (row) => row.operational_posts?.name ?? "—" },
              { key: "operator", label: "Operador", value: (row) => operatorOf(row) },
              { key: "initial", label: "Inicial", align: "right", value: (row) => csvMoney(Number(row.initial_amount)), render: (row) => money(Number(row.initial_amount)) },
              {
                key: "expected",
                label: "Esperado",
                align: "right",
                value: (row) => (row.expected_amount == null ? "" : csvMoney(Number(row.expected_amount))),
                render: (row) => (row.expected_amount == null ? "—" : money(Number(row.expected_amount))),
              },
              {
                key: "final",
                label: "Contado",
                align: "right",
                value: (row) => (row.final_amount == null ? "" : csvMoney(Number(row.final_amount))),
                render: (row) => (row.final_amount == null ? "—" : money(Number(row.final_amount))),
              },
              {
                key: "difference",
                label: "Diferença",
                align: "right",
                value: (row) => (row.difference_amount == null ? "" : csvMoney(Number(row.difference_amount))),
                render: (row) => {
                  if (row.status !== "closed" || row.difference_amount == null) return "—"
                  const diff = Number(row.difference_amount)
                  if (Math.abs(diff) <= TOLERANCE) return <Pill tone="success">Bateu</Pill>
                  return <Pill tone={diff < 0 ? "danger" : "warning"}>{money(diff)}</Pill>
                },
              },
              {
                key: "status",
                label: "Situação",
                value: (row) => (row.status === "open" ? "Aberto" : row.status === "closed" ? "Fechado" : "Cancelado"),
              },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Movimentos de caixa por tipo"
              filename={`movimentos_caixa_tipo_${period.from}_${period.to}`}
              rows={data.byType}
              rowKey={(row) => row.type}
              footer="Registrados no PDV. Entradas de venda em dinheiro ficam de fora."
              columns={[
                { key: "type", label: "Tipo", value: (row) => label(posMovementLabel, row.type) },
                { key: "count", label: "Quantidade", align: "right", value: (row) => row.count },
                { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
              ]}
            />
            <ReportTable
              title="Sangrias e trocos confirmados pelo fiscal"
              filename={`sangrias_fiscal_${period.from}_${period.to}`}
              rows={data.floorMoves}
              rowKey={(row) => row.id}
              empty="Nenhuma confirmação do fiscal no período"
              columns={[
                { key: "created_at", label: "Data", value: (row) => formatDateTimeBR(row.created_at) },
                { key: "type", label: "Tipo", value: (row) => label(floorMovementLabel, row.movement_type) },
                { key: "register", label: "Caixa", value: (row) => row.operational_posts?.name ?? "—" },
                { key: "employee", label: "Colaborador", value: (row) => row.employees?.name ?? "—" },
              ]}
            />
          </div>

          <ReportTable
            title="Sangrias, reforços e retiradas"
            filename={`sangrias_reforcos_${period.from}_${period.to}`}
            rows={data.cashMoves}
            rowKey={(row) => row.id}
            empty="Nenhuma sangria, reforço ou retirada no período"
            columns={[
              { key: "occurred_at", label: "Data", value: (row) => formatDateTimeBR(row.occurred_at) },
              { key: "type", label: "Tipo", value: (row) => label(posMovementLabel, row.movement_type) },
              { key: "register", label: "Caixa", value: (row) => data.sessionById.get(row.cash_session_id)?.operational_posts?.name ?? "—" },
              { key: "by", label: "Registrado por", value: (row) => row.user_profiles?.name ?? "—" },
              { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(Number(row.amount)), render: (row) => money(Number(row.amount)) },
              { key: "notes", label: "Observação", value: (row) => row.notes ?? "" },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
