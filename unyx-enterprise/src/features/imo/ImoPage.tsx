import type { ReactNode } from "react"
import { Navigate, useNavigate, useParams } from "react-router-dom"
import { ClipboardList, LayoutDashboard, ListTodo, type LucideIcon } from "lucide-react"

import { PageHeader } from "@/components/shared/PageHeader"
import { Button } from "@/components/ui/button"

import { ActionsTab } from "./ActionsTab"
import { AssessmentDetail } from "./AssessmentDetail"
import { AssessmentsTab } from "./AssessmentsTab"
import { ImoDashboard } from "./ImoDashboard"

const tabs: Array<{ slug: string; label: string; icon: LucideIcon; render: () => ReactNode }> = [
  { slug: "", label: "Painel", icon: LayoutDashboard, render: () => <ImoDashboard /> },
  { slug: "avaliacoes", label: "Avaliações", icon: ClipboardList, render: () => <AssessmentsTab /> },
  { slug: "acoes", label: "Plano de ação", icon: ListTodo, render: () => <ActionsTab /> },
]

export function ImoPage() {
  const { tab = "", id } = useParams()
  const navigate = useNavigate()
  const current = tabs.find((t) => t.slug === tab)
  if (!current || (id && tab !== "avaliacoes")) return <Navigate to="/app/imo" replace />

  return (
    <>
      <PageHeader
        large
        title="Maturidade operacional"
        description="Avalie a estrutura da operação, veja o que é crítico e acompanhe o plano de melhoria."
      />
      <div className="space-y-6 p-6">
        <nav
          aria-label="Seções da maturidade"
          className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border bg-[color:var(--bg-surface)] p-1 shadow-sm"
        >
          {tabs.map(({ slug, label, icon: Icon }) => (
            <Button
              key={slug || "index"}
              type="button"
              size="sm"
              variant={slug === current.slug ? "default" : "ghost"}
              aria-current={slug === current.slug ? "page" : undefined}
              className="h-8 shrink-0 rounded-md px-3 text-xs"
              onClick={() => void navigate(slug ? `/app/imo/${slug}` : "/app/imo")}
            >
              <Icon className="size-3.5" />
              {label}
            </Button>
          ))}
        </nav>
        {id ? <AssessmentDetail id={id} /> : current.render()}
      </div>
    </>
  )
}
