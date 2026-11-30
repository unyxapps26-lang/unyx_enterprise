import { useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, ChefHat, Clock, Truck } from "lucide-react"

import { MetricGrid } from "@/features/erp/ui"
import { deliveryStatusLabel, label, priorityLabel, productionStatusLabel } from "@/features/reports/labels"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, groupRows, hours, minutesBetween, money, percent } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { formatDateTimeBR } from "@/lib/format"
import { listReportDeliveries, listReportProductionOrders } from "@/services/reportsApi"
import type { DeliveryOrder, ProductionOrder } from "@/types/domain"

/** Prazo da entrega: previsão informada, senão o horário agendado. */
function deadlineOf(order: DeliveryOrder) {
  return order.estimated_delivery_at ?? order.scheduled_for ?? null
}

function deliveryLate(order: DeliveryOrder, now: number) {
  const deadline = deadlineOf(order)
  if (!deadline) return null
  if (order.status === "delivered" && order.delivered_at) return new Date(order.delivered_at).getTime() > new Date(deadline).getTime()
  if (order.status === "cancelled" || order.status === "failed") return null
  return new Date(deadline).getTime() < now
}

// Pedido de produção não guarda o horário de conclusão: usa a última atualização como aproximação.
function productionLate(order: ProductionOrder, now: number) {
  if (!order.promised_at || order.status === "cancelled") return null
  if (order.status === "ready" || order.status === "delivered") return new Date(order.updated_at).getTime() > new Date(order.promised_at).getTime()
  return new Date(order.promised_at).getTime() < now
}

export default function DeliveriesReport({ period }: { period: ReportPeriod }) {
  const deliveries = useReportQuery("deliveries", period, listReportDeliveries)
  const production = useReportQuery("production-orders", period, listReportProductionOrders)
  // Momento de referência para "atrasado" em pedidos ainda abertos.
  const [now] = useState(() => Date.now())

  const data = useMemo(() => {
    const list = deliveries.data ?? []
    const valid = list.filter((order) => order.status !== "cancelled")
    const delivered = list.filter((order) => order.status === "delivered")
    const late = list.filter((order) => deliveryLate(order, now) === true)
    const fees = valid.reduce((sum, order) => sum + Number(order.delivery_fee ?? 0), 0)
    const durations = delivered
      .map((order) => minutesBetween(order.dispatched_at, order.delivered_at))
      .filter((value): value is number => value != null && value >= 0)
    const avgRoute = durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null

    const courierOf = (order: DeliveryOrder) => order.employees?.name ?? order.courier_name ?? "Sem entregador"
    const byCourier = groupRows(
      valid,
      courierOf,
      (order) => ({ name: courierOf(order), count: 0, delivered: 0, late: 0, failed: 0, fees: 0, routeMinutes: 0, routes: 0 }),
      (acc, order) => {
        acc.count += 1
        if (order.status === "delivered") acc.delivered += 1
        if (order.status === "failed") acc.failed += 1
        if (deliveryLate(order, now)) acc.late += 1
        acc.fees += Number(order.delivery_fee ?? 0)
        const minutes = minutesBetween(order.dispatched_at, order.delivered_at)
        if (minutes != null && minutes >= 0) {
          acc.routeMinutes += minutes
          acc.routes += 1
        }
      }
    ).sort((a, b) => b.count - a.count)

    const neighborhoodOf = (order: DeliveryOrder) => [order.neighborhood, order.city].filter(Boolean).join(" · ") || "Sem bairro"
    const byNeighborhood = groupRows(
      valid,
      neighborhoodOf,
      (order) => ({ name: neighborhoodOf(order), count: 0, late: 0, fees: 0, amount: 0 }),
      (acc, order) => {
        acc.count += 1
        if (deliveryLate(order, now)) acc.late += 1
        acc.fees += Number(order.delivery_fee ?? 0)
        acc.amount += Number(order.total_amount ?? 0)
      }
    ).sort((a, b) => b.count - a.count)

    const orders = production.data ?? []
    const productionLateList = orders
      .map((order) => ({ ...order, late: productionLate(order, now) }))
      .sort((a, b) => b.ordered_at.localeCompare(a.ordered_at))
    const byPriority = groupRows(
      orders.filter((order) => order.status !== "cancelled"),
      (order) => order.priority,
      (order) => ({ priority: order.priority, count: 0, done: 0, onTime: 0, late: 0, open: 0 }),
      (acc, order) => {
        acc.count += 1
        const isLate = productionLate(order, now)
        if (order.status === "ready" || order.status === "delivered") {
          acc.done += 1
          if (isLate === false) acc.onTime += 1
        } else {
          acc.open += 1
        }
        if (isLate) acc.late += 1
      }
    ).sort((a, b) => ["urgent", "high", "normal"].indexOf(a.priority) - ["urgent", "high", "normal"].indexOf(b.priority))

    return {
      list: [...list].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      valid,
      delivered,
      late,
      fees,
      avgRoute,
      byCourier,
      byNeighborhood,
      productionLateList,
      byPriority,
      productionLateCount: productionLateList.filter((order) => order.late).length,
    }
  }, [deliveries.data, now, production.data])

  return (
    <ReportState queries={[deliveries, production]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              { title: "Entregas", value: data.valid.length, detail: `${data.delivered.length} entregues · ${percent(data.delivered.length, data.valid.length)}`, icon: <Truck /> },
              {
                title: "Entregas atrasadas",
                value: data.late.length,
                detail: "Entregues depois do previsto ou ainda em aberto com prazo vencido",
                icon: <AlertTriangle />,
                tone: data.late.length ? "danger" : "",
              },
              {
                title: "Tempo médio de rota",
                value: data.avgRoute == null ? "—" : hours(data.avgRoute),
                detail: "Da saída até a entrega",
                icon: <Clock />,
              },
              { title: "Taxas de entrega", value: money(data.fees), detail: "Soma das taxas cobradas (sem canceladas)", icon: <CheckCircle2 /> },
              {
                title: "Produção atrasada",
                value: data.productionLateCount,
                detail: "Pedidos de produção prontos depois do prometido ou em aberto com prazo vencido",
                icon: <ChefHat />,
                tone: data.productionLateCount ? "warning" : "",
              },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Entregas por entregador"
              filename={`entregas_entregador_${period.from}_${period.to}`}
              rows={data.byCourier}
              rowKey={(row) => row.name}
              empty="Nenhuma entrega no período"
              columns={[
                { key: "name", label: "Entregador", value: (row) => row.name },
                { key: "count", label: "Entregas", align: "right", value: (row) => row.count },
                { key: "delivered", label: "Entregues", align: "right", value: (row) => row.delivered },
                { key: "late", label: "Atrasadas", align: "right", value: (row) => row.late, render: (row) => (row.late ? <Pill tone="danger">{row.late}</Pill> : "—") },
                { key: "failed", label: "Falharam", align: "right", value: (row) => row.failed },
                { key: "route", label: "Rota média", align: "right", value: (row) => (row.routes ? Math.round(row.routeMinutes / row.routes) : ""), render: (row) => (row.routes ? hours(row.routeMinutes / row.routes) : "—") },
                { key: "fees", label: "Taxas", align: "right", value: (row) => csvMoney(row.fees), render: (row) => money(row.fees) },
              ]}
            />
            <ReportTable
              title="Entregas por bairro"
              filename={`entregas_bairro_${period.from}_${period.to}`}
              rows={data.byNeighborhood}
              rowKey={(row) => row.name}
              empty="Nenhuma entrega no período"
              columns={[
                { key: "name", label: "Bairro", value: (row) => row.name },
                { key: "count", label: "Entregas", align: "right", value: (row) => row.count },
                { key: "late", label: "Atrasadas", align: "right", value: (row) => row.late },
                { key: "amount", label: "Pedidos", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
                { key: "fees", label: "Taxas", align: "right", value: (row) => csvMoney(row.fees), render: (row) => money(row.fees) },
              ]}
            />
          </div>

          <ReportTable
            title="Entregas do período"
            filename={`entregas_${period.from}_${period.to}`}
            rows={data.list}
            rowKey={(row) => row.id}
            empty="Nenhuma entrega no período"
            columns={[
              { key: "created", label: "Criada em", value: (row) => formatDateTimeBR(row.created_at) },
              { key: "customer", label: "Cliente", value: (row) => row.customers?.name ?? row.customer_name },
              { key: "neighborhood", label: "Bairro", value: (row) => row.neighborhood ?? "—" },
              { key: "courier", label: "Entregador", value: (row) => row.employees?.name ?? row.courier_name ?? "—" },
              { key: "status", label: "Situação", value: (row) => label(deliveryStatusLabel, row.status) },
              { key: "deadline", label: "Prazo", value: (row) => (deadlineOf(row) ? formatDateTimeBR(deadlineOf(row)) : "—") },
              {
                key: "delivered",
                label: "Entregue em",
                value: (row) => (row.delivered_at ? formatDateTimeBR(row.delivered_at) : "—"),
                render: (row) => {
                  const lateNow = deliveryLate(row, now)
                  const text = row.delivered_at ? formatDateTimeBR(row.delivered_at) : "—"
                  return lateNow ? <Pill tone="danger">{row.delivered_at ? text : "Atrasada"}</Pill> : text
                },
              },
              { key: "total", label: "Total", align: "right", value: (row) => csvMoney(Number(row.total_amount ?? 0)), render: (row) => money(Number(row.total_amount ?? 0)) },
            ]}
          />

          <ReportTable
            title="Produção por prioridade"
            filename={`producao_prioridade_${period.from}_${period.to}`}
            rows={data.byPriority}
            rowKey={(row) => row.priority}
            empty="Nenhum pedido de produção no período"
            footer="Pedidos não guardam a hora em que ficaram prontos: usa a última atualização do pedido para comparar com o prazo."
            columns={[
              { key: "priority", label: "Prioridade", value: (row) => label(priorityLabel, row.priority) },
              { key: "count", label: "Pedidos", align: "right", value: (row) => row.count },
              { key: "done", label: "Prontos/entregues", align: "right", value: (row) => row.done },
              { key: "onTime", label: "No prazo", align: "right", value: (row) => row.onTime },
              { key: "late", label: "Atrasados", align: "right", value: (row) => row.late, render: (row) => (row.late ? <Pill tone="danger">{row.late}</Pill> : "—") },
              { key: "open", label: "Em aberto", align: "right", value: (row) => row.open },
            ]}
          />

          <ReportTable
            title="Pedidos de produção"
            filename={`pedidos_producao_${period.from}_${period.to}`}
            rows={data.productionLateList}
            rowKey={(row) => row.id}
            empty="Nenhum pedido de produção no período"
            columns={[
              { key: "code", label: "Pedido", value: (row) => row.order_code },
              { key: "ordered", label: "Pedido em", value: (row) => formatDateTimeBR(row.ordered_at) },
              { key: "customer", label: "Cliente", value: (row) => row.customers?.name ?? row.customer_name },
              { key: "priority", label: "Prioridade", value: (row) => label(priorityLabel, row.priority) },
              { key: "status", label: "Situação", value: (row) => label(productionStatusLabel, row.status) },
              {
                key: "promised",
                label: "Prometido para",
                value: (row) => (row.promised_at ? formatDateTimeBR(row.promised_at) : "—"),
                render: (row) =>
                  row.promised_at ? (row.late ? <Pill tone="danger">{formatDateTimeBR(row.promised_at)}</Pill> : formatDateTimeBR(row.promised_at)) : "—",
              },
              { key: "items", label: "Itens", value: (row) => (row.production_order_items ?? []).map((item) => `${item.quantity}× ${item.product_name}`).join("; ") },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
