import { useMemo, useState } from "react"
import { Cake, CreditCard, Megaphone, UserMinus, Users } from "lucide-react"

import { Select } from "@/components/ui/select"
import { MetricGrid } from "@/features/erp/ui"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, dayOf, groupRows, money } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { localDateKey } from "@/features/operational/utils"
import { formatDateBR } from "@/lib/format"
import {
  listReportCustomerPurchases,
  listReportCustomers,
  listReportOpenReceivables,
  listReportSales,
} from "@/services/reportsApi"

// Para saber a última compra de cada cliente, olha o último ano inteiro.
function lastYear(): ReportPeriod {
  const from = new Date()
  from.setDate(from.getDate() - 365)
  return { from: localDateKey(from), to: localDateKey() }
}

function daysSince(date: string) {
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000)
}

/** Dias do período no formato MM-DD (para aniversariantes). */
function monthDaysIn(period: ReportPeriod) {
  const set = new Set<string>()
  const cursor = new Date(`${period.from}T12:00:00`)
  const end = new Date(`${period.to}T12:00:00`)
  while (cursor <= end && set.size < 366) {
    set.add(`${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`)
    cursor.setDate(cursor.getDate() + 1)
  }
  return set
}

export default function CustomersReport({ period }: { period: ReportPeriod }) {
  const [inactiveDays, setInactiveDays] = useState("60")
  const yearRange = useMemo(() => lastYear(), [])
  const customers = useReportQuery("customers", null, listReportCustomers)
  const sales = useReportQuery("sales", period, listReportSales)
  const history = useReportQuery("customer-purchases-year", yearRange, listReportCustomerPurchases)
  const receivables = useReportQuery("open-receivables", null, listReportOpenReceivables)

  const data = useMemo(() => {
    const list = customers.data ?? []
    const byId = new Map(list.map((customer) => [customer.id, customer]))

    const ranking = groupRows(
      (sales.data ?? []).filter((sale) => sale.status === "completed" && sale.customer_id),
      (sale) => sale.customer_id as string,
      (sale) => ({
        id: sale.customer_id as string,
        name: byId.get(sale.customer_id as string)?.name ?? sale.customers?.name ?? sale.customer_name ?? "Cliente",
        code: byId.get(sale.customer_id as string)?.customer_code ?? "",
        count: 0,
        total: 0,
        last: sale.sold_at,
      }),
      (acc, sale) => {
        acc.count += 1
        acc.total += Number(sale.total_amount)
        if (sale.sold_at > acc.last) acc.last = sale.sold_at
      }
    ).sort((a, b) => b.total - a.total)
    const rankedRevenue = ranking.reduce((sum, row) => sum + row.total, 0)

    const lastPurchase = new Map<string, { last: string; total: number; count: number }>()
    for (const sale of history.data ?? []) {
      const id = sale.customer_id as string
      const current = lastPurchase.get(id) ?? { last: sale.sold_at, total: 0, count: 0 }
      current.total += Number(sale.total_amount)
      current.count += 1
      if (sale.sold_at > current.last) current.last = sale.sold_at
      lastPurchase.set(id, current)
    }
    const limit = Number(inactiveDays)
    const inactive = list
      .filter((customer) => customer.status === "active")
      .map((customer) => {
        const info = lastPurchase.get(customer.id)
        return { ...customer, last: info?.last ?? null, yearTotal: info?.total ?? 0, yearCount: info?.count ?? 0, days: info ? daysSince(info.last) : null }
      })
      // Só quem já comprou no último ano e parou; quem nunca comprou não entra.
      .filter((row) => row.days != null && row.days >= limit)
      .sort((a, b) => b.yearTotal - a.yearTotal)

    const today = localDateKey()
    const credit = groupRows(
      receivables.data ?? [],
      (row) => row.customer_id,
      (row) => ({ id: row.customer_id, open: 0, overdue: 0, oldestDue: row.due_date }),
      (acc, row) => {
        const balance = Number(row.amount) - Number(row.paid_amount ?? 0)
        acc.open += balance
        if (row.due_date < today) acc.overdue += balance
        if (row.due_date < acc.oldestDue) acc.oldestDue = row.due_date
      }
    )
    const creditById = new Map(credit.map((row) => [row.id, row]))
    const creditRows = list
      .filter((customer) => Number(customer.credit_limit ?? 0) > 0 || creditById.has(customer.id))
      .map((customer) => {
        const info = creditById.get(customer.id)
        const limitValue = Number(customer.credit_limit ?? 0)
        const open = info?.open ?? 0
        return {
          ...customer,
          limitValue,
          open,
          overdue: info?.overdue ?? 0,
          oldestDue: info?.oldestDue ?? null,
          available: limitValue - open,
          usage: limitValue > 0 ? open / limitValue : null,
        }
      })
      .sort((a, b) => b.overdue - a.overdue || b.open - a.open)

    const monthDays = monthDaysIn(period)
    const birthdays = list
      .filter((customer) => customer.status !== "inactive" && customer.birth_date && monthDays.has(customer.birth_date.slice(5, 10)))
      .sort((a, b) => (a.birth_date ?? "").slice(5).localeCompare((b.birth_date ?? "").slice(5)))

    const optIn = list.filter((customer) => customer.marketing_opt_in && customer.status === "active")

    return { list, ranking, rankedRevenue, inactive, creditRows, birthdays, optIn }
  }, [customers.data, history.data, inactiveDays, period, receivables.data, sales.data])

  const overdueTotal = data.creditRows.reduce((sum, row) => sum + row.overdue, 0)
  const overdueCount = data.creditRows.filter((row) => row.overdue > 0).length

  return (
    <ReportState queries={[customers, sales, history, receivables]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              {
                title: "Clientes que compraram",
                value: data.ranking.length,
                detail: `Com cliente identificado na venda · ${money(data.rankedRevenue)}`,
                icon: <Users />,
              },
              {
                title: "Parados",
                value: data.inactive.length,
                detail: `Compraram no último ano e estão há ${inactiveDays} dias ou mais sem comprar`,
                icon: <UserMinus />,
                tone: data.inactive.length ? "warning" : "",
              },
              {
                title: "Inadimplentes",
                value: `${overdueCount} · ${money(overdueTotal)}`,
                detail: "Clientes com parcelas vencidas em aberto",
                icon: <CreditCard />,
                tone: overdueCount ? "danger" : "",
              },
              { title: "Aniversariantes", value: data.birthdays.length, detail: "Fazem aniversário dentro do período", icon: <Cake /> },
              { title: "Aceitam marketing", value: data.optIn.length, detail: "Clientes ativos que autorizaram contato", icon: <Megaphone /> },
            ]}
          />

          <ReportTable
            title="Clientes que mais compram"
            filename={`clientes_ranking_${period.from}_${period.to}`}
            rows={data.ranking}
            rowKey={(row) => row.id}
            empty="Nenhuma venda com cliente identificado no período"
            columns={[
              { key: "position", label: "#", value: (row) => data.ranking.indexOf(row) + 1 },
              { key: "code", label: "Código", value: (row) => row.code || "—" },
              { key: "name", label: "Cliente", value: (row) => row.name },
              { key: "count", label: "Compras", align: "right", value: (row) => row.count },
              { key: "total", label: "Total", align: "right", value: (row) => csvMoney(row.total), render: (row) => money(row.total) },
              { key: "ticket", label: "Ticket médio", align: "right", value: (row) => csvMoney(row.total / row.count), render: (row) => money(row.total / row.count) },
              { key: "last", label: "Última no período", value: (row) => formatDateBR(dayOf(row.last)) },
            ]}
          />

          <ReportTable
            title="Clientes parados"
            filename={`clientes_parados_${inactiveDays}_dias`}
            rows={data.inactive}
            rowKey={(row) => row.id}
            empty="Nenhum cliente parado com esse prazo"
            footer="Clientes ativos que compraram nos últimos 12 meses e pararam. Ordenados pelo quanto compraram no ano."
            toolbar={
              <Select
                className="w-44"
                value={inactiveDays}
                onValueChange={setInactiveDays}
                aria-label="Dias sem comprar"
                options={["30", "60", "90", "180"].map((value) => ({ value, label: `Parado há ${value}+ dias` }))}
              />
            }
            columns={[
              { key: "name", label: "Cliente", value: (row) => row.name },
              { key: "phone", label: "Telefone", value: (row) => row.phone ?? "—" },
              { key: "last", label: "Última compra", value: (row) => (row.last ? formatDateBR(dayOf(row.last)) : "—") },
              { key: "days", label: "Dias sem comprar", align: "right", value: (row) => row.days ?? "" },
              { key: "yearCount", label: "Compras no ano", align: "right", value: (row) => row.yearCount },
              { key: "yearTotal", label: "Total no ano", align: "right", value: (row) => csvMoney(row.yearTotal), render: (row) => money(row.yearTotal) },
            ]}
          />

          <ReportTable
            title="Crédito dos clientes"
            filename="credito_clientes"
            rows={data.creditRows}
            rowKey={(row) => row.id}
            empty="Nenhum cliente com limite de crédito ou conta a receber em aberto"
            footer="Situação atual: em aberto = parcelas a receber ainda não pagas."
            columns={[
              { key: "name", label: "Cliente", value: (row) => row.name },
              { key: "class", label: "Classe", value: (row) => row.customer_class ?? "—" },
              { key: "terms", label: "Prazo", value: (row) => (row.payment_terms_days ? `${row.payment_terms_days} dias` : "—") },
              { key: "limit", label: "Limite", align: "right", value: (row) => csvMoney(row.limitValue), render: (row) => money(row.limitValue) },
              { key: "open", label: "Em aberto", align: "right", value: (row) => csvMoney(row.open), render: (row) => money(row.open) },
              {
                key: "usage",
                label: "Uso do limite",
                align: "right",
                value: (row) => (row.usage == null ? "" : Math.round(row.usage * 100)),
                render: (row) =>
                  row.usage == null ? "—" : (
                    <Pill tone={row.usage > 1 ? "danger" : row.usage > 0.8 ? "warning" : "neutral"}>{Math.round(row.usage * 100)}%</Pill>
                  ),
              },
              {
                key: "overdue",
                label: "Vencido",
                align: "right",
                value: (row) => csvMoney(row.overdue),
                render: (row) => (row.overdue > 0 ? <span className="font-medium text-red-700 dark:text-red-300">{money(row.overdue)}</span> : "—"),
              },
              { key: "oldestDue", label: "Vencimento mais antigo", value: (row) => (row.oldestDue ? formatDateBR(row.oldestDue) : "—") },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Aniversariantes do período"
              filename={`aniversariantes_${period.from}_${period.to}`}
              rows={data.birthdays}
              rowKey={(row) => row.id}
              empty="Nenhum aniversariante no período"
              columns={[
                { key: "birthday", label: "Dia", value: (row) => (row.birth_date ? `${row.birth_date.slice(8, 10)}/${row.birth_date.slice(5, 7)}` : "") },
                { key: "name", label: "Cliente", value: (row) => row.name },
                { key: "phone", label: "Telefone", value: (row) => row.phone ?? "—" },
                { key: "marketing", label: "Aceita contato", value: (row) => (row.marketing_opt_in ? "Sim" : "Não") },
              ]}
            />
            <ReportTable
              title="Aceitam receber marketing"
              filename="clientes_marketing"
              rows={data.optIn}
              rowKey={(row) => row.id}
              empty="Nenhum cliente autorizou contato"
              columns={[
                { key: "name", label: "Cliente", value: (row) => row.name },
                { key: "phone", label: "Telefone", value: (row) => row.phone ?? "—" },
                { key: "email", label: "E-mail", value: (row) => row.email ?? "—" },
                { key: "city", label: "Cidade", value: (row) => row.city ?? "—" },
              ]}
            />
          </div>
        </div>
      )}
    </ReportState>
  )
}
