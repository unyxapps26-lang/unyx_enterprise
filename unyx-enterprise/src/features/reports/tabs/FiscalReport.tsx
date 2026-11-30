import { useMemo } from "react"
import { Ban, CheckCircle2, FileText, FileWarning, Receipt } from "lucide-react"

import { MetricGrid } from "@/features/erp/ui"
import { fiscalModeLabel, fiscalStatusLabel, fiscalTypeLabel, label } from "@/features/reports/labels"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { csvMoney, groupRows, money } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { formatDateTimeBR } from "@/lib/format"
import { listReportFiscalDocuments, listReportSales } from "@/services/reportsApi"

export default function FiscalReport({ period }: { period: ReportPeriod }) {
  const documents = useReportQuery("fiscal-documents", period, listReportFiscalDocuments)
  const sales = useReportQuery("sales", period, listReportSales)

  const data = useMemo(() => {
    const docs = documents.data ?? []
    const active = docs.filter((doc) => doc.status !== "cancelled")
    const nfce = docs.filter((doc) => doc.doc_type === "nfce_draft")
    const authorized = nfce.filter((doc) => doc.operation_mode === "sefaz_authorized" && doc.status !== "cancelled")
    const rejected = docs.filter((doc) => doc.operation_mode === "sefaz_rejected")
    const cancelled = docs.filter((doc) => doc.status === "cancelled")
    const pending = nfce.filter(
      (doc) => doc.status !== "cancelled" && (doc.operation_mode === "sefaz_pending" || doc.operation_mode === "offline")
    )

    const withDocument = new Set(active.map((doc) => doc.sale_id).filter(Boolean))
    const salesWithoutDocument = (sales.data ?? [])
      .filter((sale) => sale.status === "completed" && !withDocument.has(sale.id))
      .sort((a, b) => b.sold_at.localeCompare(a.sold_at))

    const summary = groupRows(
      docs,
      (doc) => `${doc.doc_type}|${doc.status === "cancelled" ? "cancelled" : doc.operation_mode}`,
      (doc) => ({
        key: `${doc.doc_type}|${doc.status === "cancelled" ? "cancelled" : doc.operation_mode}`,
        type: label(fiscalTypeLabel, doc.doc_type),
        situation: doc.status === "cancelled" ? "Cancelado" : label(fiscalModeLabel, doc.operation_mode),
        count: 0,
        total: 0,
      }),
      (acc, doc) => {
        acc.count += 1
        acc.total += Number(doc.sales?.total_amount ?? 0)
      }
    ).sort((a, b) => b.count - a.count)

    const reasons = groupRows(
      rejected,
      (doc) => doc.sefaz_rejection_reason?.trim() || "Sem motivo informado",
      (doc) => ({ reason: doc.sefaz_rejection_reason?.trim() || "Sem motivo informado", count: 0 }),
      (acc) => {
        acc.count += 1
      }
    ).sort((a, b) => b.count - a.count)

    return {
      docs: [...docs].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      active,
      authorized,
      rejected,
      cancelled,
      pending,
      salesWithoutDocument,
      summary,
      reasons,
    }
  }, [documents.data, sales.data])

  return (
    <ReportState queries={[documents, sales]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              { title: "Documentos emitidos", value: data.active.length, detail: "Cupons e NFC-e não cancelados", icon: <FileText /> },
              { title: "NFC-e autorizadas", value: data.authorized.length, detail: "Autorizadas pela SEFAZ", icon: <CheckCircle2 />, tone: "success" },
              {
                title: "Rejeitadas ou pendentes",
                value: `${data.rejected.length} · ${data.pending.length}`,
                detail: "Rejeitadas pela SEFAZ · aguardando envio ou em contingência",
                icon: <FileWarning />,
                tone: data.rejected.length ? "danger" : data.pending.length ? "warning" : "",
              },
              { title: "Canceladas", value: data.cancelled.length, detail: "Documentos cancelados", icon: <Ban /> },
              {
                title: "Vendas sem documento",
                value: data.salesWithoutDocument.length,
                detail: "Vendas concluídas sem cupom nem NFC-e",
                icon: <Receipt />,
                tone: data.salesWithoutDocument.length ? "warning" : "",
              },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <ReportTable
              title="Documentos por tipo e situação"
              filename={`fiscal_resumo_${period.from}_${period.to}`}
              rows={data.summary}
              rowKey={(row) => row.key}
              columns={[
                { key: "type", label: "Tipo", value: (row) => row.type },
                { key: "situation", label: "Situação", value: (row) => row.situation },
                { key: "count", label: "Quantidade", align: "right", value: (row) => row.count },
                { key: "total", label: "Valor das vendas", align: "right", value: (row) => csvMoney(row.total), render: (row) => money(row.total) },
              ]}
            />
            <ReportTable
              title="Motivos de rejeição"
              filename={`fiscal_rejeicoes_motivo_${period.from}_${period.to}`}
              rows={data.reasons}
              rowKey={(row) => row.reason}
              empty="Nenhuma rejeição no período"
              columns={[
                { key: "reason", label: "Motivo", value: (row) => row.reason },
                { key: "count", label: "Vezes", align: "right", value: (row) => row.count },
              ]}
            />
          </div>

          <ReportTable
            title="Vendas sem documento fiscal"
            filename={`vendas_sem_documento_${period.from}_${period.to}`}
            rows={data.salesWithoutDocument}
            rowKey={(row) => row.id}
            empty="Todas as vendas do período têm documento"
            footer="Vendas concluídas no período sem cupom ou NFC-e ativo emitido no mesmo período."
            columns={[
              { key: "sold_at", label: "Data", value: (row) => formatDateTimeBR(row.sold_at) },
              { key: "operator", label: "Operador", value: (row) => row.user_profiles?.name ?? "—" },
              { key: "register", label: "Caixa", value: (row) => row.operational_posts?.name ?? "—" },
              { key: "customer", label: "Cliente", value: (row) => row.customers?.name ?? row.customer_name ?? "—" },
              { key: "total", label: "Valor", align: "right", value: (row) => csvMoney(Number(row.total_amount)), render: (row) => money(Number(row.total_amount)) },
            ]}
          />

          <ReportTable
            title="Documentos emitidos"
            filename={`documentos_fiscais_${period.from}_${period.to}`}
            rows={data.docs}
            rowKey={(row) => row.id}
            columns={[
              { key: "created_at", label: "Data", value: (row) => formatDateTimeBR(row.created_at) },
              { key: "type", label: "Tipo", value: (row) => label(fiscalTypeLabel, row.doc_type) },
              { key: "number", label: "Série/Número", value: (row) => (row.number ? `${row.series ?? ""}/${row.number}` : "—") },
              { key: "status", label: "Situação", value: (row) => label(fiscalStatusLabel, row.status) },
              {
                key: "mode",
                label: "SEFAZ",
                value: (row) => label(fiscalModeLabel, row.operation_mode),
                render: (row) => (
                  <Pill
                    tone={
                      row.operation_mode === "sefaz_authorized"
                        ? "success"
                        : row.operation_mode === "sefaz_rejected"
                          ? "danger"
                          : row.operation_mode === "sefaz_pending"
                            ? "warning"
                            : "neutral"
                    }
                  >
                    {label(fiscalModeLabel, row.operation_mode)}
                  </Pill>
                ),
              },
              { key: "customer", label: "Cliente", value: (row) => row.sales?.customer_name ?? "—" },
              {
                key: "total",
                label: "Valor",
                align: "right",
                value: (row) => csvMoney(Number(row.sales?.total_amount ?? 0)),
                render: (row) => (row.sales ? money(Number(row.sales.total_amount)) : "—"),
              },
              { key: "rejection", label: "Rejeição", value: (row) => row.sefaz_rejection_reason ?? "" },
              { key: "by", label: "Emitido por", value: (row) => row.user_profiles?.name ?? "—" },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
