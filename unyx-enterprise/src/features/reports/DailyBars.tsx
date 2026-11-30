import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { SectionCard } from "@/features/erp/ui"
import { formatDateBR } from "@/lib/format"

/** Barras por dia de uma única medida (uma cor, valor na dica ao passar o mouse). */
export function DailyBars({
  title,
  data,
  format,
  seriesName,
}: {
  title: string
  data: Array<{ date: string; value: number }>
  format: (value: number) => string
  seriesName: string
}) {
  return (
    <SectionCard title={title}>
      {data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nada no período</p>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 8, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-soft, #e2e8f0)" />
              <XAxis
                dataKey="date"
                tickFormatter={(value: string) => formatDateBR(value).slice(0, 5)}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "currentColor" }}
                minTickGap={16}
              />
              <YAxis
                tickFormatter={(value: number) => format(value)}
                tickLine={false}
                axisLine={false}
                width={84}
                tick={{ fontSize: 11, fill: "currentColor" }}
              />
              <Tooltip
                cursor={{ fill: "rgba(148,163,184,0.15)" }}
                labelFormatter={(value) => formatDateBR(String(value))}
                formatter={(value) => [format(Number(value)), seriesName]}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
              />
              <Bar dataKey="value" name={seriesName} fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </SectionCard>
  )
}
