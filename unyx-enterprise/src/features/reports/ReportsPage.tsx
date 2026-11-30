import { useEffect, useMemo, useState } from "react"
import { BarChart2, Clock, Download, TrendingDown, Users } from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { BentoGrid } from "@/components/bento/BentoGrid"
import { MetricCard } from "@/components/bento/MetricCard"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import {
  useBranches,
  useReconcileSchedulesByScale,
  useReportEvents,
  useSchedules,
} from "@/hooks/useUnyxData"
import { dayClosure } from "@/features/allocation/scaleReconciliation"
import { localDateKey } from "@/features/operational/utils"
import { useAppStore } from "@/store/useAppStore"
import { buildCsv, downloadCsv } from "@/lib/exportCsv"
import { formatDateBR } from "@/lib/format"
import { eventLabel } from "@/lib/status"
import { ScheduleComplianceAudit } from "@/features/reports/ScheduleComplianceAudit"
import { computeRecurrence } from "@/features/reports/recurrence"

function getRelativeISODate(daysOffset: number) {
  const date = new Date()
  date.setDate(date.getDate() + daysOffset)
  return localDateKey(date)
}

// Dia do evento no fuso local: um evento às 22h não pode cair no dia seguinte (UTC).
function eventDay(eventTime: string) {
  return localDateKey(new Date(eventTime))
}

export function ReportsPage() {
  const [startDate, setStartDate] = useState(() => getRelativeISODate(-30))
  const [endDate, setEndDate] = useState(() => getRelativeISODate(0))
  // Busca o período escolhido e o anterior de mesmo tamanho (usado no comparativo).
  const fetchRange = useMemo(() => {
    const start = new Date(`${startDate}T12:00:00`)
    const end = new Date(`${endDate}T12:00:00`)
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1)
    start.setDate(start.getDate() - days)
    return { from: localDateKey(start), to: endDate }
  }, [startDate, endDate])
  const events = useReportEvents(startDate && endDate ? fetchRange : undefined)
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const branches = useBranches()
  const reconcile = useReconcileSchedulesByScale()
  const today = localDateKey()
  const todaySchedules = useSchedules(today)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [employeeFilter, setEmployeeFilter] = useState("")
  const [branchFilter, setBranchFilter] = useState("")
  const [sectorFilter, setSectorFilter] = useState("")

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // O relatório do dia só é gerado quando a escala do dia termina (a última saída prevista).
  const closure = useMemo(
    () => dayClosure(todaySchedules.data ?? [], new Date(nowMs)),
    [nowMs, todaySchedules.data]
  )
  const todayOpen = todaySchedules.isSuccess && !closure.closed
  const reportEndDate = todayOpen && endDate >= today ? getRelativeISODate(-1) : endDate

  // Com o dia encerrado, confirma pela escala o que ninguém registrou, para o relatório sair completo.
  const reconcileBranchKey = (
    selectedBranchId ? [selectedBranchId] : (branches.data ?? []).map((branch) => branch.id)
  ).join(",")
  const dayIsClosed = todaySchedules.isSuccess && closure.closed
  useEffect(() => {
    if (!dayIsClosed || !reconcileBranchKey) return
    void (async () => {
      for (const branchId of reconcileBranchKey.split(",")) {
        try {
          await reconcile.mutateAsync({ branch_id: branchId, date: today, grace_minutes: 0 })
        } catch {
          // Sem a conferência instalada o relatório usa o que consta no sistema.
        }
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayIsClosed, reconcileBranchKey, today])

  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const e of events.data ?? []) {
      if (!map.has(e.employee_id)) map.set(e.employee_id, e.employees?.name ?? "Desconhecido")
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [events.data])

  const branchOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const event of events.data ?? []) {
      if (!map.has(event.branch_id)) {
        map.set(event.branch_id, event.branches?.name ?? "Filial")
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [events.data])

  const sectorOptions = useMemo(() => {
    const set = new Set<string>()
    for (const event of events.data ?? []) {
      const sector = event.employees?.sectors?.name
      if (sector) set.add(sector)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [events.data])

  const filteredEvents = useMemo(() => {
    const list = events.data ?? []
    return list.filter((e) => {
      const d = eventDay(e.event_time)
      const inRange = d >= startDate && d <= reportEndDate
      const inEmployee = !employeeFilter || e.employee_id === employeeFilter
      const inBranch = !branchFilter || e.branch_id === branchFilter
      const inSector = !sectorFilter || e.employees?.sectors?.name === sectorFilter
      return inRange && inEmployee && inBranch && inSector
    })
  }, [branchFilter, employeeFilter, events.data, reportEndDate, sectorFilter, startDate])

  const periodDays = useMemo(() => {
    const start = new Date(startDate)
    const end = new Date(endDate)
    return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1)
  }, [startDate, endDate])

  const prevPeriodEvents = useMemo(() => {
    const list = events.data ?? []
    const prevEnd = new Date(startDate)
    prevEnd.setDate(prevEnd.getDate() - 1)
    const prevStart = new Date(prevEnd)
    prevStart.setDate(prevStart.getDate() - periodDays + 1)
    const ps = localDateKey(prevStart)
    const pe = localDateKey(prevEnd)
    return list.filter((e) => {
      const d = eventDay(e.event_time)
      const inRange = d >= ps && d <= pe
      const inEmployee = !employeeFilter || e.employee_id === employeeFilter
      const inBranch = !branchFilter || e.branch_id === branchFilter
      const inSector = !sectorFilter || e.employees?.sectors?.name === sectorFilter
      return inRange && inEmployee && inBranch && inSector
    })
  }, [branchFilter, employeeFilter, events.data, periodDays, sectorFilter, startDate])

  const recurrence = useMemo(
    () => computeRecurrence(filteredEvents, prevPeriodEvents),
    [filteredEvents, prevPeriodEvents]
  )
  const recurrentCount = recurrence.filter((row) => row.recurrent).length

  function exportRecurrence() {
    const headers = [
      { key: "name", label: "Colaborador" },
      { key: "branch", label: "Filial" },
      { key: "sector", label: "Setor" },
      { key: "absences", label: "Faltas" },
      { key: "delays", label: "Atrasos" },
      { key: "occurrences", label: "Ocorrências" },
      { key: "total", label: "Total" },
      { key: "days", label: "Dias com problema" },
      { key: "previous", label: "Período anterior" },
      { key: "recurrent", label: "Reincidente" },
    ]
    const rows = recurrence.map((row) => ({ ...row, recurrent: row.recurrent ? "Sim" : "Nao" }))
    downloadCsv(buildCsv(rows, headers), `reincidencia_${startDate}_${endDate}.csv`)
  }

  const stats = useMemo(() => {
    const total = filteredEvents.length
    const absences = filteredEvents.filter(
      (e) => e.event_type === "falta_detectada"
    ).length
    const delays = filteredEvents.filter(
      (e) => e.event_type === "atraso_detectado"
    ).length
    const occurrences = filteredEvents.filter(
      (e) => e.event_type === "ocorrencia_registrada"
    ).length

    const employeeCounts: Record<string, { name: string; issues: number }> = {}
    for (const e of filteredEvents) {
      if (
        e.event_type === "falta_detectada" ||
        e.event_type === "atraso_detectado" ||
        e.event_type === "ocorrencia_registrada"
      ) {
        const id = e.employee_id
        if (!employeeCounts[id]) {
          employeeCounts[id] = { name: e.employees?.name ?? "Desconhecido", issues: 0 }
        }
        employeeCounts[id].issues++
      }
    }

    const topEmployees = Object.values(employeeCounts)
      .sort((a, b) => b.issues - a.issues)
      .slice(0, 5)

    const eventBreakdown: Record<string, number> = {}
    const branchCounts: Record<string, { name: string; total: number }> = {}
    const sectorCounts: Record<string, { name: string; total: number }> = {}
    for (const e of filteredEvents) {
      eventBreakdown[e.event_type] = (eventBreakdown[e.event_type] ?? 0) + 1
      const branchName = e.branches?.name ?? "Filial"
      const sectorName = e.employees?.sectors?.name ?? "Sem setor"
      branchCounts[e.branch_id] = branchCounts[e.branch_id] ?? {
        name: branchName,
        total: 0,
      }
      branchCounts[e.branch_id].total++
      sectorCounts[sectorName] = sectorCounts[sectorName] ?? {
        name: sectorName,
        total: 0,
      }
      sectorCounts[sectorName].total++
    }

    return {
      total,
      absences,
      delays,
      occurrences,
      topEmployees,
      eventBreakdown,
      topBranches: Object.values(branchCounts)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5),
      topSectors: Object.values(sectorCounts)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5),
    }
  }, [filteredEvents])

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; faltas: number; atrasos: number; ocorrencias: number; total: number }>()
    for (const e of filteredEvents) {
      const day = eventDay(e.event_time)
      if (!map.has(day)) map.set(day, { date: day, faltas: 0, atrasos: 0, ocorrencias: 0, total: 0 })
      const entry = map.get(day)!
      entry.total++
      if (e.event_type === "falta_detectada") entry.faltas++
      if (e.event_type === "atraso_detectado") entry.atrasos++
      if (e.event_type === "ocorrencia_registrada") entry.ocorrencias++
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
  }, [filteredEvents])

  const typeChartData = useMemo(() => {
    return Object.entries(stats.eventBreakdown)
      .map(([type, count]) => ({
        label: eventLabel[type as keyof typeof eventLabel] ?? type,
        total: count,
      }))
      .sort((a, b) => b.total - a.total)
  }, [stats.eventBreakdown])

  function handleExport() {
    const headers = [
      { key: "event_time", label: "Data/Hora" },
      { key: "employee_name", label: "Colaborador" },
      { key: "event_type_label", label: "Tipo de evento" },
      { key: "branch_name", label: "Filial" },
      { key: "sector_name", label: "Setor" },
      { key: "notes", label: "Observações" },
    ]
    const rows = filteredEvents.map((e) => ({
      event_time: e.event_time,
      employee_name: e.employees?.name ?? "",
      event_type_label: eventLabel[e.event_type as keyof typeof eventLabel] ?? e.event_type,
      branch_name: e.branches?.name ?? "",
      sector_name: e.employees?.sectors?.name ?? "",
      notes: e.notes ?? "",
    }))
    downloadCsv(buildCsv(rows, headers), `relatorio_${startDate}_${endDate}.csv`)
  }

  return (
    <>
      <PageHeader
        large
        title="Relatórios"
        description="Métricas agregadas de frequência e ocorrências operacionais."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={filteredEvents.length === 0}
            >
              <Download className="mr-1.5 size-4" />
              Exportar CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-[color:var(--bg-surface)] p-3 shadow-sm">
          <span className="text-sm font-medium">Período</span>
              <Input
                className="w-36"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <span className="text-sm text-muted-foreground">até</span>
              <Input
                className="w-36"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
              {employeeOptions.length > 0 ? (
                <Select className="w-52" value={employeeFilter} onValueChange={(value) => setEmployeeFilter(value)} options={[{ value: "", label: "Todos os colaboradores" }, ...employeeOptions.map((opt) => ({ value: opt.id, label: opt.name }))]} />
              ) : null}
              {branchOptions.length > 1 ? (
                <Select className="w-44" value={branchFilter} onValueChange={(value) => setBranchFilter(value)} options={[{ value: "", label: "Todas as filiais" }, ...branchOptions.map((opt) => ({ value: opt.id, label: opt.name }))]} />
              ) : null}
              {sectorOptions.length > 0 ? (
                <Select className="w-44" value={sectorFilter} onValueChange={(value) => setSectorFilter(value)} options={[{ value: "", label: "Todos os setores" }, ...sectorOptions.map((sector) => ({ value: sector, label: sector }))]} />
              ) : null}
        </div>
        {events.isLoading ? (
          <StateBlock type="loading" title="Carregando relatório" />
        ) : events.isError ? (
          <StateBlock
            type="error"
            title="Erro ao carregar eventos"
            description={events.error.message}
          />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Período: {formatDateBR(startDate)} — {formatDateBR(reportEndDate)} ·{" "}
              {stats.total} eventos registrados
            </p>
            {todayOpen && endDate >= today && closure.closesAt ? (
              <p
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                O relatório de hoje é gerado ao fim da escala do dia, depois das{" "}
                {closure.closesAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.
                Até lá, o período mostra os dias anteriores.
              </p>
            ) : null}

            <BentoGrid>
              <MetricCard
                title="Faltas"
                value={stats.absences}
                detail="Ausências detectadas"
                icon={<Users className="size-5" />}
                className={stats.absences > 0 ? "border-red-200 dark:border-red-500/30" : undefined}
              />
              <MetricCard
                title="Atrasos"
                value={stats.delays}
                detail="Entradas tardias"
                icon={<Clock className="size-5" />}
                className={stats.delays > 0 ? "border-amber-200 dark:border-amber-500/30" : undefined}
              />
              <MetricCard
                title="Ocorrências"
                value={stats.occurrences}
                detail="Registros especiais"
                icon={<TrendingDown className="size-5" />}
              />
              <MetricCard
                title="Total de eventos"
                value={stats.total}
                detail="Todos os tipos"
                icon={<BarChart2 className="size-5" />}
              />
            </BentoGrid>

            {(() => {
              const prevAbsences = prevPeriodEvents.filter((e) => e.event_type === "falta_detectada").length
              const prevDelays = prevPeriodEvents.filter((e) => e.event_type === "atraso_detectado").length
              const prevOccurrences = prevPeriodEvents.filter((e) => e.event_type === "ocorrencia_registrada").length
              const delta = (cur: number, prev: number) => {
                if (prev === 0) return null
                const pct = Math.round(((cur - prev) / prev) * 100)
                return pct
              }
              const absencesDelta = delta(stats.absences, prevAbsences)
              const delaysDelta = delta(stats.delays, prevDelays)
              const occurrencesDelta = delta(stats.occurrences, prevOccurrences)
              if (prevPeriodEvents.length === 0) return null
              return (
                <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
                  <CardHeader>
                    <CardTitle>Comparativo com periodo anterior ({periodDays} dias)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        { label: "Faltas", cur: stats.absences, prev: prevAbsences, delta: absencesDelta },
                        { label: "Atrasos", cur: stats.delays, prev: prevDelays, delta: delaysDelta },
                        { label: "Ocorrências", cur: stats.occurrences, prev: prevOccurrences, delta: occurrencesDelta },
                      ].map((item) => (
                        <div key={item.label} className="rounded-lg border bg-slate-50 p-3 dark:bg-slate-800/60">
                          <div className="text-xs text-muted-foreground">{item.label}</div>
                          <div className="mt-1 flex items-end gap-2">
                            <span className="text-xl font-bold">{item.cur}</span>
                            <span className="text-sm text-muted-foreground">vs {item.prev}</span>
                            {item.delta != null ? (
                              <span className={`text-xs font-medium ${item.delta > 0 ? "text-red-600" : item.delta < 0 ? "text-emerald-600" : "text-slate-500"}`}>
                                {item.delta > 0 ? "+" : ""}{item.delta}%
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )
            })()}

            <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
              <CardHeader>
                <CardTitle>Eventos por dia</CardTitle>
              </CardHeader>
              <CardContent>
                {dailyChartData.length === 0 ? (
                  <StateBlock title="Sem eventos no período" />
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={dailyChartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="faltas" stroke="#ef4444" dot={false} name="Faltas" />
                        <Line type="monotone" dataKey="atrasos" stroke="#f59e0b" dot={false} name="Atrasos" />
                        <Line type="monotone" dataKey="ocorrencias" stroke="#8b5cf6" dot={false} name="Ocorrencias" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>
                    Reincidência por colaborador
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {recurrentCount} reincidente(s) · comparado aos {periodDays} dias anteriores
                    </span>
                  </CardTitle>
                  <Button type="button" variant="outline" size="sm" disabled={recurrence.length === 0} onClick={exportRecurrence}>
                    <Download className="size-3.5" />
                    CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {recurrence.length === 0 ? (
                  <StateBlock title="Nenhuma falta, atraso ou ocorrência no período" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Colaborador</th>
                          <th className="px-3 py-2 font-medium">Faltas</th>
                          <th className="px-3 py-2 font-medium">Atrasos</th>
                          <th className="px-3 py-2 font-medium">Ocorrências</th>
                          <th className="px-3 py-2 font-medium">Dias</th>
                          <th className="px-3 py-2 font-medium">Período anterior</th>
                          <th className="px-3 py-2 font-medium">Situação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recurrence.slice(0, 30).map((row) => (
                          <tr key={row.employeeId} className="border-b last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800">
                            <td className="px-3 py-2">
                              <div className="font-medium">{row.name}</div>
                              <div className="text-xs text-muted-foreground">{row.branch} · {row.sector}</div>
                            </td>
                            <td className="px-3 py-2">{row.absences || "-"}</td>
                            <td className="px-3 py-2">{row.delays || "-"}</td>
                            <td className="px-3 py-2">{row.occurrences || "-"}</td>
                            <td className="px-3 py-2">{row.days}</td>
                            <td className="px-3 py-2">
                              {row.previous}{" "}
                              <span
                                className={
                                  row.trend === "up"
                                    ? "text-red-700 dark:text-red-300"
                                    : row.trend === "down"
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : "text-muted-foreground"
                                }
                              >
                                {row.trend === "up" ? "▲ piorou" : row.trend === "down" ? "▼ melhorou" : row.trend === "same" ? "= igual" : "novo"}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              {row.recurrent ? (
                                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                                  Reincidente
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">Pontual</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {recurrence.length > 30 ? (
                      <p className="pt-2 text-xs text-muted-foreground">Mostrando 30 de {recurrence.length}. Exporte o CSV para ver todos.</p>
                    ) : null}
                  </div>
                )}
                <p className="pt-2 text-xs text-muted-foreground">
                  Reincidente: problema em 2 dias ou mais no período, ou também no período anterior.
                </p>
              </CardContent>
            </Card>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
                <CardHeader>
                  <CardTitle>Colaboradores com mais ocorrências</CardTitle>
                </CardHeader>
                <CardContent>
                  {stats.topEmployees.length === 0 ? (
                    <StateBlock title="Nenhuma ocorrência no período" />
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.topEmployees} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="issues" fill="#ef4444" radius={[0, 4, 4, 0]} name="Ocorrencias" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
                <CardHeader>
                  <CardTitle>Distribuicao por tipo de evento</CardTitle>
                </CardHeader>
                <CardContent>
                  {typeChartData.length === 0 ? (
                    <StateBlock title="Sem eventos no período" />
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={typeChartData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="total" fill="#0f172a" radius={[4, 4, 0, 0]} name="Total" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
                <CardHeader>
                  <CardTitle>Eventos por filial</CardTitle>
                </CardHeader>
                <CardContent>
                  {stats.topBranches.length === 0 ? (
                    <StateBlock title="Sem eventos por filial" />
                  ) : (
                    <div className="space-y-2">
                      {stats.topBranches.map((branch) => (
                        <div
                          key={branch.name}
                          className="flex items-center justify-between rounded-lg border bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60"
                        >
                          <span className="font-medium">{branch.name}</span>
                          <span className="text-muted-foreground">
                            {branch.total} evento(s)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
                <CardHeader>
                  <CardTitle>Eventos por setor</CardTitle>
                </CardHeader>
                <CardContent>
                  {stats.topSectors.length === 0 ? (
                    <StateBlock title="Sem eventos por setor" />
                  ) : (
                    <div className="space-y-2">
                      {stats.topSectors.map((sector) => (
                        <div
                          key={sector.name}
                          className="flex items-center justify-between rounded-lg border bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60"
                        >
                          <span className="font-medium">{sector.name}</span>
                          <span className="text-muted-foreground">
                            {sector.total} evento(s)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <ScheduleComplianceAudit
              startDate={startDate}
              endDate={endDate}
              employeeFilter={employeeFilter}
              branchFilter={branchFilter}
              sectorFilter={sectorFilter}
            />
          </>
        )}
      </div>
    </>
  )
}
