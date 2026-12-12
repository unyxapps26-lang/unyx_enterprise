/** Barras de nota 0–100 (escala fixa): número sempre escrito ao lado. */
export function ScoreBars({ rows }: { rows: Array<{ label: string; score: number | null; hint?: string }> }) {
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-2 text-sm" title={row.hint}>
          <span className="truncate">{row.label}</span>
          <span className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
            {row.score != null ? (
              <span className="block h-2 rounded-full bg-[#2563eb]" style={{ width: `${Math.max(2, Math.min(100, row.score))}%` }} />
            ) : null}
          </span>
          <span className="w-12 text-right font-medium tabular-nums">
            {row.score == null ? "—" : String(Math.round(row.score * 10) / 10).replace(".", ",")}
          </span>
        </li>
      ))}
    </ul>
  )
}
