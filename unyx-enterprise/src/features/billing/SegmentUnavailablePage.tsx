import { Store } from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { SEGMENT_LABELS } from "@/lib/segmentConfig"
import type { BusinessSegment } from "@/types/domain"

/** Página exibida no lugar de uma tela que não faz parte do segmento da empresa. */
export function SegmentUnavailablePage({ segment }: { segment: BusinessSegment | null }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md space-y-4 rounded-2xl border bg-[color:var(--bg-surface)] p-6 text-center shadow-sm">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800">
          <Store className="size-5" />
        </span>
        <div>
          <h1 className="text-lg font-semibold">Esta tela não faz parte do seu segmento</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O app mostra só o que serve para {segment ? SEGMENT_LABELS[segment] : "o segmento da empresa"}. As telas
            de cada ramo vão sendo liberadas conforme ficam prontas.
          </p>
        </div>
        <Button asChild>
          <Link to="/app">Voltar ao início</Link>
        </Button>
      </div>
    </div>
  )
}
