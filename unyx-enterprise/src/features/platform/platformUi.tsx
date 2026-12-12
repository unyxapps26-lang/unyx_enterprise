import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { SectionCard } from "@/features/erp/ui"

import { monthLabel } from "./platformLabels"

const SERIES_COLOR = "#2563eb"

/** Barras por mês de uma única medida: uma cor, valor na dica e tabela opcional para leitura exata. */
export function MonthlyBars({
  title,
  data,
  format,
  seriesName,
}: {
  title: string
  data: Array<{ month: string; value: number }>
  format: (value: number) => string
  seriesName: string
}) {
  const empty = data.every((point) => point.value === 0)
  return (
    <SectionCard title={title}>
      {empty ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nada nos últimos 12 meses</p>
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 4, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-soft, #e2e8f0)" />
              <XAxis
                dataKey="month"
                tickFormatter={(value: string) => monthLabel(value)}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "currentColor" }}
                minTickGap={8}
              />
              <YAxis
                tickFormatter={(value: number) => format(value)}
                tickLine={false}
                axisLine={false}
                width={72}
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "currentColor" }}
              />
              <Tooltip
                cursor={{ fill: "rgba(148,163,184,0.15)" }}
                labelFormatter={(value) => monthLabel(String(value))}
                formatter={(value) => [format(Number(value)), seriesName]}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
              />
              <Bar dataKey="value" name={seriesName} fill={SERIES_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <details className="pt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">Ver em tabela</summary>
        <table className="mt-2 w-full">
          <tbody>
            {data.map((point) => (
              <tr key={point.month} className="border-b last:border-0">
                <td className="py-1">{monthLabel(point.month)}</td>
                <td className="py-1 text-right font-medium text-[color:var(--text-primary)]">{format(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </SectionCard>
  )
}

/** Lista com barra horizontal proporcional (ranking de uma medida). O número fica sempre escrito. */
export function RankBars({
  rows,
  format = (value) => String(value),
  emptyText = "Nada para mostrar",
}: {
  rows: Array<{ label: string; value: number; hint?: string }>
  format?: (value: number) => string
  emptyText?: string
}) {
  const max = Math.max(0, ...rows.map((row) => row.value))
  if (rows.length === 0 || max === 0) {
    return <p className="py-4 text-center text-sm text-muted-foreground">{emptyText}</p>
  }
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-2 text-sm" title={row.hint}>
          <span className="truncate">{row.label}</span>
          <span className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
            <span
              className="block h-2 rounded-full"
              style={{ width: `${(row.value / max) * 100}%`, background: SERIES_COLOR }}
            />
          </span>
          <span className="w-10 text-right font-medium tabular-nums">{format(row.value)}</span>
        </li>
      ))}
    </ul>
  )
}
