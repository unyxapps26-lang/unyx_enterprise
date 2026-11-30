import { useMemo } from "react"
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Scale } from "lucide-react"

import { MetricGrid } from "@/features/erp/ui"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, groupRows, money } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { localDateKey } from "@/features/operational/utils"
import { formatDateBR } from "@/lib/format"
import {
  listReportFinanceEntries,
  listReportOpenReceivables,
  listReportPayables,
  listReportReceivables,
} from "@/services/reportsApi"

const AGING = [
  { key: "1-30", label: "1 a 30 dias", min: 1, max: 30 },
  { key: "31-60", label: "31 a 60 dias", min: 31, max: 60 },
  { key: "61-90", label: "61 a 90 dias", min: 61, max: 90 },
  { key: "90+", label: "Mais de 90 dias", min: 91, max: Infinity },
]

function daysLate(dueDate: string, today: string) {
  return Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${dueDate}T12:00:00`).getTime()) / 86_400_000)
}

export default function FinanceReport({ period }: { period: ReportPeriod }) {
  const receivables = useReportQuery("receivables", period, listReportReceivables)
  const payables = useReportQuery("payables", period, listReportPayables)
  const entries = useReportQuery("finance-entries", period, listReportFinanceEntries)
  const openReceivables = useReportQuery("open-receivables", null, listReportOpenReceivables)

  const data = useMemo(() => {
    const today = localDateKey()
    const rec = (receivables.data ?? []).filter((row) => row.status !== "cancelled")
    const pay = (payables.data ?? []).filter((row) => row.status !== "cancelled")
    const ent = entries.data ?? []

    const recTotal = rec.reduce((sum, row) => sum + Number(row.amount), 0)
    const recPaid = rec.reduce((sum, row) => sum + Number(row.paid_amount ?? 0), 0)
    const payTotal = pay.reduce((sum, row) => sum + Number(row.amount), 0)
    const payPaid = pay.filter((row) => row.status === "paid").reduce((sum, row) => sum + Number(row.amount), 0)
    const income = ent.filter((row) => row.kind === "income").reduce((sum, row) => sum + Number(row.amount), 0)
    const expense = ent.filter((row) => row.kind === "expense").reduce((sum, row) => sum + Number(row.amount), 0)

    // Fluxo previsto por dia: vencimentos e lançamentos com data no período.
    const days = new Map<string, { date: string; receive: number; pay: number; income: number; expense: number }>()
    const day = (date: string) => {
      let row = days.get(date)
      if (!row) {
        row = { date, receive: 0, pay: 0, income: 0, expense: 0 }
        days.set(date, row)
      }
      return row
    }
    for (const row of rec) day(row.due_date).receive += Number(row.amount)
    for (const row of pay) day(row.due_date).pay += Number(row.amount)
    for (const row of ent) {
      if (row.kind === "income") day(row.entry_date).income += Number(row.amount)
      else day(row.entry_date).expense += Number(row.amount)
    }
    const flow: Array<{ date: string; receive: number; pay: number; income: number; expense: number; balance: number; running: number }> = []
    for (const row of Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date))) {
      const balance = row.receive + row.income - row.pay - row.expense
      flow.push({ ...row, balance, running: (flow.at(-1)?.running ?? 0) + balance })
    }

    const categories = groupRows(
      [
        ...ent.map((row) => ({ kind: row.kind, category: row.category || "Sem categoria", amount: Number(row.amount), source: "Lançamento" })),
        ...pay.map((row) => ({ kind: "expense" as const, category: row.category || "Sem categoria", amount: Number(row.amount), source: "Conta a pagar" })),
      ],
      (row) => `${row.kind}|${row.category}`,
      (row) => ({ key: `${row.kind}|${row.category}`, kind: row.kind, category: row.category, amount: 0, items: 0 }),
      (acc, row) => {
        acc.amount += row.amount
        acc.items += 1
      }
    ).sort((a, b) => (a.kind === b.kind ? b.amount - a.amount : a.kind === "income" ? -1 : 1))

    // Inadimplência por faixa: todas as parcelas em aberto já vencidas (não só do período).
    const overdueOpen = (openReceivables.data ?? [])
      .map((row) => ({ ...row, balance: Number(row.amount) - Number(row.paid_amount ?? 0), late: daysLate(row.due_date, today) }))
      .filter((row) => row.late > 0 && row.balance > 0.005)
    const aging = AGING.map((band) => {
      const rows = overdueOpen.filter((row) => row.late >= band.min && row.late <= band.max)
      return { ...band, count: rows.length, amount: rows.reduce((sum, row) => sum + row.balance, 0) }
    })

    const overduePayables = pay
      .filter((row) => row.status === "open" && row.due_date < today)
      .map((row) => ({ ...row, late: daysLate(row.due_date, today) }))
      .sort((a, b) => a.due_date.localeCompare(b.due_date))

    return {
      recTotal,
      recPaid,
      payTotal,
      payPaid,
      income,
      expense,
      flow,
      categories,
      aging,
      overdueTotal: overdueOpen.reduce((sum, row) => sum + row.balance, 0),
      overdueOpen: overdueOpen.sort((a, b) => b.late - a.late),
      overduePayables,
    }
  }, [entries.data, openReceivables.data, payables.data, receivables.data])

  const result = data.recTotal + data.income - data.payTotal - data.expense

  return (
    <ReportState queries={[receivables, payables, entries, openReceivables]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              {
                title: "A receber no período",
                value: money(data.recTotal),
                detail: `Parcelas com vencimento no período · recebido ${money(data.recPaid)}`,
                icon: <ArrowDownCircle />,
              },
              {
                title: "A pagar no período",
                value: money(data.payTotal),
                detail: `Contas com vencimento no período · pago ${money(data.payPaid)}`,
                icon: <ArrowUpCircle />,
              },
              {
                title: "Saldo previsto",
                value: money(result),
                detail: "A receber + receitas lançadas − a pagar − despesas lançadas",
                icon: <Scale />,
                tone: result < 0 ? "danger" : "success",
              },
              {
                title: "Inadimplência",
                value: money(data.overdueTotal),
                detail: "Todas as parcelas a receber vencidas e não pagas (hoje)",
                icon: <AlertTriangle />,
                tone: data.overdueTotal > 0 ? "danger" : "",
              },
            ]}
          />

          <ReportTable
            title="Fluxo de caixa previsto por dia"
            filename={`fluxo_caixa_${period.from}_${period.to}`}
            rows={data.flow}
            rowKey={(row) => row.date}
            pageSize={31}
            empty="Nenhum vencimento ou lançamento no período"
            footer="Contas a receber e a pagar pela data de vencimento; lançamentos avulsos pela data do lançamento. Canceladas ficam de fora."
            columns={[
              { key: "date", label: "Dia", value: (row) => formatDateBR(row.date) },
              { key: "receive", label: "A receber", align: "right", value: (row) => csvMoney(row.receive), render: (row) => money(row.receive) },
              { key: "income", label: "Receitas", align: "right", value: (row) => csvMoney(row.income), render: (row) => money(row.income) },
              { key: "pay", label: "A pagar", align: "right", value: (row) => csvMoney(row.pay), render: (row) => money(row.pay) },
              { key: "expense", label: "Despesas", align: "right", value: (row) => csvMoney(row.expense), render: (row) => money(row.expense) },
              {
                key: "balance",
                label: "Saldo do dia",
                align: "right",
                value: (row) => csvMoney(row.balance),
                render: (row) => <span className={row.balance < 0 ? "text-red-700 dark:text-red-300" : undefined}>{money(row.balance)}</span>,
              },
              {
                key: "running",
                label: "Acumulado",
                align: "right",
                value: (row) => csvMoney(row.running),
                render: (row) => <span className={row.running < 0 ? "font-medium text-red-700 dark:text-red-300" : "font-medium"}>{money(row.running)}</span>,
              },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Receitas e despesas por categoria"
              filename={`categorias_financeiro_${period.from}_${period.to}`}
              rows={data.categories}
              rowKey={(row) => row.key}
              empty="Nenhum lançamento no período"
              footer="Despesas somam contas a pagar e lançamentos avulsos."
              columns={[
                {
                  key: "kind",
                  label: "Tipo",
                  value: (row) => (row.kind === "income" ? "Receita" : "Despesa"),
                  render: (row) => <Pill tone={row.kind === "income" ? "success" : "danger"}>{row.kind === "income" ? "Receita" : "Despesa"}</Pill>,
                },
                { key: "category", label: "Categoria", value: (row) => row.category },
                { key: "items", label: "Lançamentos", align: "right", value: (row) => row.items },
                { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
              ]}
            />
            <ReportTable
              title="Inadimplência por faixa de atraso"
              filename="inadimplencia_faixas"
              rows={data.aging}
              rowKey={(row) => row.key}
              footer="Situação de hoje, independente do período."
              columns={[
                { key: "label", label: "Atraso", value: (row) => row.label },
                { key: "count", label: "Parcelas", align: "right", value: (row) => row.count },
                { key: "amount", label: "Valor em aberto", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
              ]}
            />
          </div>

          <ReportTable
            title="Parcelas a receber vencidas"
            filename="receber_vencidas"
            rows={data.overdueOpen}
            rowKey={(row) => row.id}
            empty="Nenhuma parcela vencida"
            columns={[
              { key: "due", label: "Vencimento", value: (row) => formatDateBR(row.due_date) },
              { key: "late", label: "Dias de atraso", align: "right", value: (row) => row.late },
              { key: "customer", label: "Cliente", value: (row) => row.customers?.name ?? "—" },
              { key: "installment", label: "Parcela", value: (row) => `${row.installment_no}/${row.installments_total}` },
              { key: "description", label: "Descrição", value: (row) => row.description ?? "" },
              { key: "balance", label: "Em aberto", align: "right", value: (row) => csvMoney(row.balance), render: (row) => money(row.balance) },
            ]}
          />

          <ReportTable
            title="Contas a pagar vencidas"
            filename={`pagar_vencidas_${period.from}_${period.to}`}
            rows={data.overduePayables}
            rowKey={(row) => row.id}
            empty="Nenhuma conta a pagar vencida no período"
            columns={[
              { key: "due", label: "Vencimento", value: (row) => formatDateBR(row.due_date) },
              { key: "late", label: "Dias de atraso", align: "right", value: (row) => row.late },
              { key: "supplier", label: "Fornecedor", value: (row) => row.suppliers?.name ?? "—" },
              { key: "description", label: "Descrição", value: (row) => row.description },
              { key: "category", label: "Categoria", value: (row) => row.category ?? "—" },
              { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(Number(row.amount)), render: (row) => money(Number(row.amount)) },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
