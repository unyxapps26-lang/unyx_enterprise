import { useMemo } from "react"
import { Clock, PackageCheck, ShoppingBag, Truck } from "lucide-react"

import { MetricGrid } from "@/features/erp/ui"
import { label, purchaseStatusLabel } from "@/features/reports/labels"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, groupRows, money, percent } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { localDateKey } from "@/features/operational/utils"
import { formatDateBR } from "@/lib/format"
import { listReportPurchaseOrders } from "@/services/reportsApi"

const OPEN = new Set(["draft", "sent", "partial"])

export default function PurchasesReport({ period }: { period: ReportPeriod }) {
  const orders = useReportQuery("purchase-orders", period, listReportPurchaseOrders)

  const data = useMemo(() => {
    const today = localDateKey()
    const list = (orders.data ?? []).filter((order) => order.status !== "cancelled")
    const total = list.reduce((sum, order) => sum + Number(order.total_amount), 0)

    const bySupplier = groupRows(
      list,
      (order) => order.supplier_id,
      (order) => ({ id: order.supplier_id, name: order.suppliers?.name ?? "Fornecedor", orders: 0, amount: 0, ordered: 0, received: 0, late: 0 }),
      (acc, order) => {
        acc.orders += 1
        acc.amount += Number(order.total_amount)
        for (const item of order.purchase_order_items ?? []) {
          acc.ordered += Number(item.quantity)
          acc.received += Math.min(Number(item.received_quantity ?? 0), Number(item.quantity))
        }
        if (OPEN.has(order.status) && order.expected_date && order.expected_date < today) acc.late += 1
      }
    ).sort((a, b) => b.amount - a.amount)

    const items = groupRows(
      list.flatMap((order) => order.purchase_order_items ?? []),
      (item) => item.product_id,
      (item) => ({ id: item.product_id, name: item.product_name, quantity: 0, amount: 0, minCost: Infinity, maxCost: 0 }),
      (acc, item) => {
        const cost = Number(item.unit_cost)
        acc.quantity += Number(item.quantity)
        acc.amount += Number(item.quantity) * cost
        acc.minCost = Math.min(acc.minCost, cost)
        acc.maxCost = Math.max(acc.maxCost, cost)
      }
    ).sort((a, b) => b.amount - a.amount)

    const pending = list
      .filter((order) => OPEN.has(order.status))
      .map((order) => ({ ...order, late: Boolean(order.expected_date && order.expected_date < today) }))
      .sort((a, b) => Number(b.late) - Number(a.late) || (a.expected_date ?? "9").localeCompare(b.expected_date ?? "9"))

    return { list, total, bySupplier, items, pending }
  }, [orders.data])

  const lateCount = data.pending.filter((order) => order.late).length
  const received = data.list.filter((order) => order.status === "received").length

  return (
    <ReportState queries={[orders]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              { title: "Comprado no período", value: money(data.total), detail: "Pedidos de compra criados no período (sem cancelados)", icon: <ShoppingBag /> },
              { title: "Pedidos", value: data.list.length, detail: `${data.bySupplier.length} fornecedores`, icon: <Truck /> },
              { title: "Recebidos", value: received, detail: "Pedidos recebidos por completo", icon: <PackageCheck />, tone: "success" },
              {
                title: "Atrasados",
                value: lateCount,
                detail: "Pedidos ainda não recebidos com data prevista vencida",
                icon: <Clock />,
                tone: lateCount ? "danger" : "",
              },
            ]}
          />

          <ReportTable
            title="Compras por fornecedor"
            filename={`compras_fornecedor_${period.from}_${period.to}`}
            rows={data.bySupplier}
            rowKey={(row) => row.id}
            empty="Nenhum pedido de compra no período"
            columns={[
              { key: "name", label: "Fornecedor", value: (row) => row.name },
              { key: "orders", label: "Pedidos", align: "right", value: (row) => row.orders },
              { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
              { key: "share", label: "% das compras", align: "right", value: (row) => percent(row.amount, data.total) },
              { key: "received", label: "Itens recebidos", align: "right", value: (row) => percent(row.received, row.ordered) },
              {
                key: "late",
                label: "Atrasados",
                align: "right",
                value: (row) => row.late,
                render: (row) => (row.late ? <Pill tone="danger">{row.late}</Pill> : "—"),
              },
            ]}
          />

          <ReportTable
            title="Pedidos em aberto"
            filename={`compras_em_aberto_${period.from}_${period.to}`}
            rows={data.pending}
            rowKey={(row) => row.id}
            empty="Nenhum pedido em aberto"
            columns={[
              { key: "number", label: "Pedido", value: (row) => `#${row.number}` },
              { key: "created", label: "Criado em", value: (row) => formatDateBR(row.created_at.slice(0, 10)) },
              { key: "supplier", label: "Fornecedor", value: (row) => row.suppliers?.name ?? "—" },
              { key: "status", label: "Situação", value: (row) => label(purchaseStatusLabel, row.status) },
              {
                key: "expected",
                label: "Previsto",
                value: (row) => (row.expected_date ? formatDateBR(row.expected_date) : "—"),
                render: (row) =>
                  row.expected_date ? (
                    row.late ? <Pill tone="danger">{formatDateBR(row.expected_date)}</Pill> : formatDateBR(row.expected_date)
                  ) : (
                    "—"
                  ),
              },
              { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(Number(row.total_amount)), render: (row) => money(Number(row.total_amount)) },
            ]}
          />

          <ReportTable
            title="Produtos comprados"
            filename={`produtos_comprados_${period.from}_${period.to}`}
            rows={data.items}
            rowKey={(row) => row.id}
            empty="Nenhum item comprado no período"
            footer="Variação de custo = menor e maior custo unitário pago no período."
            columns={[
              { key: "name", label: "Produto", value: (row) => row.name },
              { key: "quantity", label: "Quantidade", align: "right", value: (row) => Number(row.quantity.toFixed(3)) },
              { key: "amount", label: "Valor", align: "right", value: (row) => csvMoney(row.amount), render: (row) => money(row.amount) },
              { key: "avg", label: "Custo médio", align: "right", value: (row) => csvMoney(row.quantity ? row.amount / row.quantity : 0), render: (row) => money(row.quantity ? row.amount / row.quantity : 0) },
              {
                key: "range",
                label: "Variação de custo",
                align: "right",
                value: (row) => `${csvMoney(row.minCost)} - ${csvMoney(row.maxCost)}`,
                render: (row) =>
                  row.maxCost - row.minCost > 0.005 ? (
                    <span>
                      {money(row.minCost)} → {money(row.maxCost)}{" "}
                      <span className="text-xs text-muted-foreground">(+{percent(row.maxCost - row.minCost, row.minCost)})</span>
                    </span>
                  ) : (
                    money(row.minCost)
                  ),
              },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
