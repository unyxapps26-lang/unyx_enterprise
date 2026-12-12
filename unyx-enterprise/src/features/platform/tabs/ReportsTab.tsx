import { Filter, Hourglass, TrendingUp, XCircle } from "lucide-react"

import { StateBlock } from "@/components/shared/StateBlock"
import { MetricGrid, SectionCard } from "@/features/erp/ui"
import { usePlatformReports } from "@/hooks/usePlatform"
import type { OrgPhase } from "@/services/platformApi"

import { MonthlyBars, RankBars } from "../platformUi"
import { percent, phaseLabel, segmentLabel } from "../platformLabels"

const count = (value: number) => String(value)

function sortedRows(record: Record<string, number>, label: (key: string) => string) {
  return Object.entries(record)
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({ label: label(key), value }))
}

export function ReportsTab() {
  const reports = usePlatformReports()

  if (reports.isLoading) return <StateBlock type="loading" title="Carregando relatórios" />
  if (reports.isError) return <StateBlock type="error" title="Erro ao carregar" description={reports.error.message} />
  const r = reports.data
  if (!r) return null

  const funnel = r.funnel

  return (
    <div className="space-y-4">
      <MetricGrid
        metrics={[
          { title: "Já testaram", value: funnel.trials_ever, detail: "Empresas que começaram um teste grátis", icon: <Filter /> },
          { title: "Em teste agora", value: funnel.in_trial, detail: "Ainda no período grátis", icon: <Hourglass /> },
          {
            title: "Converteram",
            value: funnel.converted,
            detail: `${percent(funnel.converted, funnel.trials_ever)} de quem testou pagou`,
            icon: <TrendingUp />,
            tone: "success",
          },
          {
            title: "Não converteram",
            value: funnel.expired,
            detail: `${percent(funnel.expired, funnel.trials_ever)} terminaram o teste sem pagar`,
            icon: <XCircle />,
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <MonthlyBars
          title="Cadastros por mês"
          seriesName="Cadastros"
          data={r.months.map((m) => ({ month: m.month, value: m.signups }))}
          format={count}
        />
        <MonthlyBars
          title="Conversões por mês"
          seriesName="Conversões"
          data={r.months.map((m) => ({ month: m.month, value: m.conversions }))}
          format={count}
        />
        <MonthlyBars
          title="Testes excluídos por mês"
          seriesName="Excluídos"
          data={r.months.map((m) => ({ month: m.month, value: m.deletions }))}
          format={count}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Por situação">
          <RankBars rows={sortedRows(r.phases as Record<string, number>, (key) => phaseLabel[key as OrgPhase] ?? key)} />
        </SectionCard>
        <SectionCard title="Pagantes por plano">
          <RankBars rows={sortedRows(r.plans, (key) => key.charAt(0).toUpperCase() + key.slice(1))} emptyText="Nenhuma empresa pagante ainda" />
        </SectionCard>
        <SectionCard title="Por ramo">
          <RankBars rows={sortedRows(r.segments, segmentLabel)} />
        </SectionCard>
      </div>

      <SectionCard
        title="Módulos mais usados"
        footer={`Empresas com algum registro em cada módulo, de ${r.clients_total} empresa(s) cliente(s).`}
      >
        <RankBars
          rows={[...r.module_usage]
            .sort((a, b) => b.organizations - a.organizations)
            .map((item) => ({ label: item.label, value: item.organizations, hint: percent(item.organizations, r.clients_total) }))}
          emptyText="Nenhum módulo usado ainda"
        />
      </SectionCard>
    </div>
  )
}
