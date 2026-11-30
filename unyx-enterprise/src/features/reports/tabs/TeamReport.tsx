import { useMemo } from "react"
import { BookOpenCheck, GraduationCap, Megaphone, MailOpen } from "lucide-react"

import { roleLabel } from "@/app/layout/navConfig"
import { MetricGrid, Notice } from "@/features/erp/ui"
import { Pill, ReportState, ReportTable } from "@/features/reports/reportKit"
import { percent } from "@/features/reports/reportMath"
import { useReportQuery, type ReportPeriod } from "@/features/reports/useReportQuery"
import { formatDateTimeBR } from "@/lib/format"
import {
  listReportCommsPosts,
  listReportCommsReads,
  listReportTrainingItems,
  listReportTrainingProgress,
  listReportUsers,
  teamReportsEnabled,
  type ReportUser,
} from "@/services/reportsApi"
import type { CommsPost } from "@/types/domain"

const trainingTypeLabel: Record<string, string> = {
  article: "Artigo",
  video: "Vídeo",
  checklist: "Checklist",
  link: "Link",
}

/** Quem deveria ler: usuários da filial do comunicado (ou todos, se for para a empresa), menos o autor. */
function audienceOf(post: CommsPost, users: ReportUser[]) {
  return users.filter(
    (user) => user.id !== post.author_id && (!post.branch_id || !user.branch_id || user.branch_id === post.branch_id)
  )
}

export default function TeamReport({ period }: { period: ReportPeriod }) {
  const enabled = useReportQuery("team-enabled", null, () => teamReportsEnabled())
  const users = useReportQuery("users", null, listReportUsers)
  const items = useReportQuery("training-items", null, listReportTrainingItems)
  const progress = useReportQuery("training-progress", null, () => listReportTrainingProgress())
  const posts = useReportQuery("comms-posts", period, listReportCommsPosts)
  const postIds = (posts.data ?? []).map((post) => post.id)
  // A chave inclui os comunicados, para buscar de novo quando a lista muda.
  const reads = useReportQuery(`comms-reads:${postIds.join(",")}`, period, () => listReportCommsReads(postIds), {
    enabled: posts.isSuccess,
  })

  const data = useMemo(() => {
    const userList = [...(users.data ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    const userIds = new Set(userList.map((user) => user.id))
    const trainings = [...(items.data ?? [])].sort((a, b) => a.title.localeCompare(b.title))

    const completed = new Map<string, Map<string, string | null>>()
    for (const row of progress.data ?? []) {
      if (!row.completed || !userIds.has(row.user_id)) continue
      const byUser = completed.get(row.user_id) ?? new Map<string, string | null>()
      byUser.set(row.training_id, row.completed_at)
      completed.set(row.user_id, byUser)
    }

    const byPerson = userList.map((user) => {
      const done = completed.get(user.id) ?? new Map<string, string | null>()
      const doneCount = trainings.filter((item) => done.has(item.id)).length
      const pending = trainings.filter((item) => !done.has(item.id)).map((item) => item.title)
      const last = Array.from(done.values()).filter(Boolean).sort().at(-1) ?? null
      return { ...user, doneCount, pending, last }
    }).sort((a, b) => a.doneCount - b.doneCount || a.name.localeCompare(b.name))

    const byTraining = trainings.map((item) => {
      const done = userList.filter((user) => completed.get(user.id)?.has(item.id))
      return { ...item, done: done.length, missing: userList.filter((user) => !completed.get(user.id)?.has(item.id)).map((user) => user.name) }
    })

    const readSet = new Set((reads.data ?? []).map((row) => `${row.post_id}|${row.user_id}`))
    const postRows = [...(posts.data ?? [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((post) => {
        const audience = audienceOf(post, userList)
        const unread = audience.filter((user) => !readSet.has(`${post.id}|${user.id}`))
        return { ...post, audience: audience.length, readCount: audience.length - unread.length, unread: unread.map((user) => user.name) }
      })

    const readingByPerson = userList
      .map((user) => {
        const relevant = (posts.data ?? []).filter((post) => audienceOf(post, [user]).length > 0)
        const readCount = relevant.filter((post) => readSet.has(`${post.id}|${user.id}`)).length
        return { ...user, total: relevant.length, readCount }
      })
      .filter((row) => row.total > 0)
      .sort((a, b) => a.readCount / a.total - b.readCount / b.total || a.name.localeCompare(b.name))

    const slots = userList.length * trainings.length
    const doneSlots = byPerson.reduce((sum, row) => sum + row.doneCount, 0)
    const audienceTotal = postRows.reduce((sum, row) => sum + row.audience, 0)
    const readTotal = postRows.reduce((sum, row) => sum + row.readCount, 0)

    return { userList, trainings, byPerson, byTraining, postRows, readingByPerson, slots, doneSlots, audienceTotal, readTotal }
  }, [items.data, posts.data, progress.data, reads.data, users.data])

  if (enabled.data === false) {
    return (
      <Notice>
        Este relatório precisa de uma regra no banco para os gerentes verem os treinamentos e as leituras da equipe. Até lá,
        cada pessoa só enxerga os próprios dados e os números ficariam errados. Peça para aplicar o script{" "}
        <code className="font-mono text-xs">supabase/team_reports_access.sql</code> no SQL Editor do Supabase.
      </Notice>
    )
  }

  return (
    <ReportState queries={[enabled, users, items, progress, posts, reads]}>
      {() => (
        <div className="space-y-4">
          <MetricGrid
            metrics={[
              { title: "Treinamentos ativos", value: data.trainings.length, detail: `${data.userList.length} usuários ativos no escopo`, icon: <GraduationCap /> },
              {
                title: "Conclusão dos treinamentos",
                value: percent(data.doneSlots, data.slots),
                detail: `${data.doneSlots} de ${data.slots} (pessoas × treinamentos)`,
                icon: <BookOpenCheck />,
              },
              { title: "Comunicados no período", value: data.postRows.length, detail: "Publicados no período escolhido", icon: <Megaphone /> },
              {
                title: "Leitura dos comunicados",
                value: percent(data.readTotal, data.audienceTotal),
                detail: `${data.readTotal} leituras de ${data.audienceTotal} esperadas`,
                icon: <MailOpen />,
              },
            ]}
          />

          <ReportTable
            title="Treinamentos por pessoa"
            filename="treinamentos_por_pessoa"
            rows={data.byPerson}
            rowKey={(row) => row.id}
            empty="Nenhum usuário ativo"
            footer="Situação atual (não depende do período). Ordenado de quem fez menos para quem fez mais."
            columns={[
              { key: "name", label: "Pessoa", value: (row) => row.name },
              { key: "role", label: "Função", value: (row) => roleLabel[row.role] ?? row.role },
              { key: "done", label: "Concluídos", align: "right", value: (row) => `${row.doneCount}/${data.trainings.length}` },
              {
                key: "pct",
                label: "%",
                align: "right",
                value: (row) => percent(row.doneCount, data.trainings.length),
                render: (row) => (
                  <Pill tone={row.doneCount === data.trainings.length ? "success" : row.doneCount === 0 ? "danger" : "warning"}>
                    {percent(row.doneCount, data.trainings.length)}
                  </Pill>
                ),
              },
              { key: "pending", label: "Pendentes", value: (row) => row.pending.join("; ") || "—" },
              { key: "last", label: "Último concluído", value: (row) => (row.last ? formatDateTimeBR(row.last) : "—") },
            ]}
          />

          <ReportTable
            title="Treinamentos"
            filename="treinamentos_resumo"
            rows={data.byTraining}
            rowKey={(row) => row.id}
            empty="Nenhum treinamento ativo"
            columns={[
              { key: "title", label: "Treinamento", value: (row) => row.title },
              { key: "type", label: "Tipo", value: (row) => trainingTypeLabel[row.type] ?? row.type },
              { key: "duration", label: "Duração", align: "right", value: (row) => (row.duration_minutes ? `${row.duration_minutes} min` : "—") },
              { key: "done", label: "Concluíram", align: "right", value: (row) => `${row.done}/${data.userList.length}` },
              { key: "pct", label: "%", align: "right", value: (row) => percent(row.done, data.userList.length) },
              { key: "missing", label: "Falta fazer", value: (row) => row.missing.join("; ") || "—" },
            ]}
          />

          <ReportTable
            title="Leitura dos comunicados"
            filename={`comunicados_leitura_${period.from}_${period.to}`}
            rows={data.postRows}
            rowKey={(row) => row.id}
            empty="Nenhum comunicado publicado no período"
            footer="Público = usuários ativos da filial do comunicado (ou da empresa toda), sem contar o autor. Comunicados por setor contam a filial inteira, porque o usuário não tem setor no cadastro."
            columns={[
              { key: "created", label: "Publicado em", value: (row) => formatDateTimeBR(row.created_at) },
              { key: "title", label: "Comunicado", value: (row) => row.title },
              { key: "author", label: "Autor", value: (row) => row.user_profiles?.name ?? "—" },
              { key: "target", label: "Para", value: (row) => [row.branches?.name ?? "Todas as filiais", row.sectors?.name].filter(Boolean).join(" · ") },
              { key: "read", label: "Leram", align: "right", value: (row) => `${row.readCount}/${row.audience}` },
              {
                key: "pct",
                label: "%",
                align: "right",
                value: (row) => percent(row.readCount, row.audience),
                render: (row) => (
                  <Pill tone={row.audience === 0 || row.readCount === row.audience ? "success" : row.readCount / row.audience < 0.5 ? "danger" : "warning"}>
                    {percent(row.readCount, row.audience)}
                  </Pill>
                ),
              },
              { key: "unread", label: "Não leram", value: (row) => row.unread.join("; ") || "—" },
            ]}
          />

          <ReportTable
            title="Leitura por pessoa"
            filename={`comunicados_por_pessoa_${period.from}_${period.to}`}
            rows={data.readingByPerson}
            rowKey={(row) => row.id}
            empty="Nenhum comunicado no período"
            columns={[
              { key: "name", label: "Pessoa", value: (row) => row.name },
              { key: "role", label: "Função", value: (row) => roleLabel[row.role] ?? row.role },
              { key: "read", label: "Leu", align: "right", value: (row) => `${row.readCount}/${row.total}` },
              { key: "pct", label: "%", align: "right", value: (row) => percent(row.readCount, row.total) },
            ]}
          />
        </div>
      )}
    </ReportState>
  )
}
