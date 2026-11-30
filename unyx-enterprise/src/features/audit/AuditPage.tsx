import { Fragment, useMemo, useState } from "react"
import { ChevronDown, ChevronRight, ClipboardList, Download, PieChart as PieChartIcon, RefreshCw, Search } from "lucide-react"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"

import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { useAllAuditLogs, useBranches } from "@/hooks/useUnyxData"
import { buildCsv, downloadCsv } from "@/lib/exportCsv"
import { formatDateTimeBR } from "@/lib/format"
import { useAppStore } from "@/store/useAppStore"
import type { AuditLog } from "@/types/domain"

import { auditReason, describeChanges } from "./auditDetails"

const AUDIT_COLORS = [
  "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6",
  "#14b8a6", "#f97316", "#ec4899", "#0ea5e9", "#84cc16",
  "#6366f1", "#a855f7", "#f43f5e", "#06b6d4", "#eab308",
]

const actionLabels: Record<string, string> = {
  // Onboarding
  bootstrap_first_access: "Primeiro acesso",
  complete_onboarding: "Configuração inicial",
  // Colaboradores
  create_employee: "Cadastro de colaborador",
  update_employee: "Edição de colaborador",
  deactivate_employee: "Desativação de colaborador",
  activate_employee: "Reativação de colaborador",
  delete_employee: "Exclusão de colaborador",
  import_employees: "Importação de colaboradores",
  // Escalas
  create_schedule: "Criação de escala",
  update_schedule: "Edição de escala",
  delete_schedule: "Exclusão de escala",
  delete_schedules_bulk: "Exclusão em lote de escalas",
  import_schedules: "Importação de escalas",
  copy_schedules: "Cópia de escalas",
  schedule_reconciled_by_scale: "Conferência automática pela escala",
  schedule_attendance_corrected: "Correção retroativa de horários",
  // Eventos operacionais
  record_event: "Registro de evento operacional",
  entrada_confirmada: "Entrada confirmada",
  atraso_detectado: "Atraso detectado",
  falta_detectada: "Falta detectada",
  intervalo_solicitado: "Intervalo solicitado",
  intervalo_iniciado: "Intervalo iniciado",
  retorno_confirmado: "Retorno confirmado",
  saida_confirmada: "Saída confirmada",
  ocorrencia_registrada: "Ocorrência registrada",
  operational_action_blocked: "Ação operacional bloqueada",
  ai_agent_action_status_updated: "Status de ação da IA atualizado",
  // Alocação
  operational_post_created: "Criação de posto operacional",
  operational_post_updated: "Atualização de posto operacional",
  post_allocated: "Alocação de posto",
  post_allocation_transferred: "Transferência de alocação",
  post_allocation_finalized: "Finalização de alocação",
  // Caixa / sangria
  sangria_confirmada: "Sangria confirmada",
  abertura_caixa: "Abertura de caixa",
  fechamento_caixa: "Fechamento de caixa",
  troco_reforco: "Reforço de troco",
  troca_caixa_confirmada: "Troca de caixa confirmada",
  // Filiais e setores
  create_branch: "Criação de filial",
  update_branch: "Edição de filial",
  toggle_branch: "Ativação / desativação de filial",
  create_sector: "Criação de setor",
  update_sector: "Edição de setor",
  toggle_sector: "Ativação / desativação de setor",
  // PDV e produtos
  product_catalog_imported: "Importação de catálogo PDV",
  product_category_deleted: "Exclusão de categoria PDV",
  product_category_deleted_with_products: "Exclusão de categoria e produtos PDV",
  production_order_created: "Pedido de produção criado",
  production_order_updated: "Pedido de produção atualizado",
  production_order_deleted: "Pedido de produção excluído",
  // Clientes
  customer_created: "Cadastro de cliente",
  customer_updated: "Edição de cliente",
  customer_deleted: "Exclusão de cliente",
  // Frente de loja
  operational_note_created: "Anotação criada",
  operational_note_updated: "Anotação atualizada",
  operational_note_deleted: "Anotação excluída",
  operational_form_created: "Formulário criado",
  operational_form_updated: "Formulário atualizado",
  operational_form_deleted: "Formulário excluído",
  operational_form_submitted: "Formulário respondido",
  // Configurações e plano
  update_settings: "Atualização de configurações",
  update_organization: "Atualização da empresa",
  organization_updated: "Atualização da empresa",
  organization_plan_updated: "Atualização de plano",
  payment_approved: "Pagamento aprovado",
  admin_trial_extended: "Teste estendido pelo suporte",
  admin_module_grant: "Módulo liberado pelo suporte",
  // Comunicados
  create_post: "Publicação de comunicado",
  update_post: "Edição de comunicado",
  delete_post: "Exclusão de comunicado",
  // Usuários
  invite_user: "Convite de usuário",
  cancel_invitation: "Cancelamento de convite",
  update_user_role: "Alteração de permissão",
  current_user_profile_updated: "Atualização de perfil",
  set_user_active: "Ativação / desativação de usuário",
  set_user_branch: "Alteração de filial do usuário",
  remove_user: "Remoção de usuário",
}

const entityLabels: Record<string, string> = {
  employee: "Colaborador",
  employees: "Colaborador",
  schedule: "Escala",
  schedules: "Escala",
  branch: "Filial",
  branches: "Filial",
  sector: "Setor",
  sectors: "Setor",
  attendance_event: "Evento de presença",
  attendance_events: "Evento de presença",
  operational_setting: "Configuração operacional",
  operational_settings: "Configuração operacional",
  operational_posts: "Posto operacional",
  post_allocations: "Alocação de posto",
  cash_movements: "Movimento de caixa",
  comms_post: "Comunicado",
  comms_posts: "Comunicado",
  operational_notes: "Anotação operacional",
  operational_forms: "Formulário operacional",
  operational_form_responses: "Resposta de formulário",
  ai_agent_actions: "Ação da IA",
  customers: "Cliente",
  payment_requests: "Pagamento do plano",
  subscriptions: "Assinatura",
  organization_modules: "Módulo da empresa",
  user: "Usuário",
  user_profiles: "Perfil de usuário",
  organization: "Empresa",
  organizations: "Empresa",
  invitation: "Convite",
  invitations: "Convite",
}

function labelFor(map: Record<string, string>, key: string) {
  if (map[key]) return map[key]
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

const PAGE_SIZE = 50

export function AuditPage() {
  const logs = useAllAuditLogs()
  const branches = useBranches()
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [actionFilter, setActionFilter] = useState("")
  const [entityFilter, setEntityFilter] = useState("")
  const [userFilter, setUserFilter] = useState("")
  const [branchFilter, setBranchFilter] = useState(selectedBranchId ?? "")
  const [search, setSearch] = useState("")
  const [expanded, setExpanded] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)

  const all = useMemo(() => logs.data ?? [], [logs.data])

  const actionOptions = useMemo(
    () =>
      Array.from(new Set(all.map((l) => l.action)))
        .map((a) => ({ value: a, label: labelFor(actionLabels, a) }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR")),
    [all]
  )
  const entityOptions = useMemo(
    () =>
      Array.from(new Set(all.map((l) => l.entity_type)))
        .map((e) => ({ value: e, label: labelFor(entityLabels, e) }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR")),
    [all]
  )
  const userOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of all) if (l.user_id) map.set(l.user_id, l.user_profiles?.name ?? "Usuário")
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"))
  }, [all])

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all.filter((l) => {
      const day = l.created_at.slice(0, 10)
      if (branchFilter && l.branch_id !== branchFilter) return false
      if (actionFilter && l.action !== actionFilter) return false
      if (entityFilter && l.entity_type !== entityFilter) return false
      if (userFilter === "system" ? l.user_id : userFilter && l.user_id !== userFilter) return false
      if (fromDate && day < fromDate) return false
      if (toDate && day > toDate) return false
      if (q) {
        const text = [labelFor(actionLabels, l.action), l.user_profiles?.name, JSON.stringify(l.new_value ?? ""), JSON.stringify(l.old_value ?? "")]
          .join(" ")
          .toLowerCase()
        if (!text.includes(q)) return false
      }
      return true
    })
  }, [all, branchFilter, actionFilter, entityFilter, userFilter, fromDate, toDate, search])

  const filtersActive = Boolean(fromDate || toDate || actionFilter || entityFilter || userFilter || branchFilter || search)

  const actionChartData = useMemo(() => {
    const map = new Map<string, number>()
    for (const log of filteredLogs) {
      const label = labelFor(actionLabels, log.action)
      map.set(label, (map.get(label) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([label, total]) => ({ label, total }))
      .sort((a, b) => b.total - a.total)
  }, [filteredLogs])

  function clearFilters() {
    setFromDate("")
    setToDate("")
    setActionFilter("")
    setEntityFilter("")
    setUserFilter("")
    setBranchFilter("")
    setSearch("")
    setLimit(PAGE_SIZE)
  }

  function exportCsv() {
    const branchName = (id: string | null) => (branches.data ?? []).find((b) => b.id === id)?.name ?? ""
    const rows = filteredLogs.map((l) => ({
      data: formatDateTimeBR(l.created_at),
      acao: labelFor(actionLabels, l.action),
      entidade: labelFor(entityLabels, l.entity_type),
      usuario: l.user_profiles?.name ?? (l.user_id ? "" : "Sistema"),
      filial: branchName(l.branch_id),
      motivo: auditReason(l.new_value) ?? "",
      detalhes: describeChanges(l.old_value, l.new_value)
        .map((c) => (c.before != null ? `${c.label}: ${c.before} -> ${c.after}` : `${c.label}: ${c.after}`))
        .join(" | "),
    }))
    const headers = [
      { key: "data", label: "Data" },
      { key: "acao", label: "Acao" },
      { key: "entidade", label: "Entidade" },
      { key: "usuario", label: "Usuario" },
      { key: "filial", label: "Filial" },
      { key: "motivo", label: "Motivo" },
      { key: "detalhes", label: "Detalhes" },
    ]
    downloadCsv(buildCsv(rows, headers), "auditoria.csv")
  }

  function renderDetails(log: AuditLog) {
    const changes = describeChanges(log.old_value, log.new_value)
    if (changes.length === 0) return <p className="text-xs text-muted-foreground">Sem detalhes registrados.</p>
    return (
      <div className="grid gap-1 text-xs sm:grid-cols-2">
        {changes.map((change) => (
          <div key={change.field} className="min-w-0">
            <span className="font-medium">{change.label}: </span>
            {change.before != null ? (
              <>
                <span className="text-red-700 line-through dark:text-red-300">{change.before}</span>{" "}
                <span className="text-emerald-700 dark:text-emerald-300">{change.after}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{change.after}</span>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        large
        title="Auditoria"
        description="Trilha das ações feitas no sistema: quem fez, quando, o que mudou e por quê."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" type="button" aria-label="Atualizar" onClick={() => void logs.refetch()}>
              <RefreshCw className="size-4" />
            </Button>
            <Button variant="outline" type="button" disabled={filteredLogs.length === 0} onClick={exportCsv}>
              <Download className="size-4" />
              Exportar CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-6 p-6">
        <div className="grid gap-2 rounded-lg border bg-[color:var(--bg-surface)] p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Buscar em ações, usuários, motivos e valores" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <Input type="date" aria-label="De" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input type="date" aria-label="Até" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <Select aria-label="Ação" value={actionFilter} onValueChange={setActionFilter} options={[{ value: "", label: "Todas as ações" }, ...actionOptions]} />
          <Select aria-label="Entidade" value={entityFilter} onValueChange={setEntityFilter} options={[{ value: "", label: "Todos os tipos" }, ...entityOptions]} />
          <Select
            aria-label="Usuário"
            value={userFilter}
            onValueChange={setUserFilter}
            options={[{ value: "", label: "Todos os usuários" }, { value: "system", label: "Sistema / automático" }, ...userOptions]}
          />
          <Select
            aria-label="Filial"
            value={branchFilter}
            onValueChange={setBranchFilter}
            options={[{ value: "", label: "Todas as filiais" }, ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
          />
          {filtersActive ? (
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Limpar filtros
              </Button>
            </div>
          ) : null}
        </div>

        {actionChartData.length > 0 ? (
          <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChartIcon className="size-5" />
                Distribuição por ação
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <div className="relative mx-auto h-52 w-52 shrink-0 sm:mx-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={actionChartData} cx="50%" cy="50%" innerRadius={62} outerRadius={96} paddingAngle={2} dataKey="total" strokeWidth={0}>
                        {actionChartData.map((entry, index) => (
                          <Cell key={entry.label} fill={AUDIT_COLORS[index % AUDIT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value, _name, props) => [value, (props.payload as { label?: string } | undefined)?.label ?? ""]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-bold leading-none">{filteredLogs.length}</span>
                    <span className="mt-1 text-xs text-muted-foreground">registros</span>
                  </div>
                </div>
                <div className="flex max-h-52 flex-1 flex-col gap-2 overflow-y-auto">
                  {actionChartData.map((entry, index) => (
                    <button
                      key={entry.label}
                      type="button"
                      className="flex items-center justify-between gap-2 rounded-md px-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      onClick={() => {
                        const match = actionOptions.find((o) => o.label === entry.label)
                        if (match) setActionFilter(match.value)
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: AUDIT_COLORS[index % AUDIT_COLORS.length] }} />
                        <span className="truncate text-sm text-[color:var(--text-secondary)]">{entry.label}</span>
                      </span>
                      <span className="text-sm font-semibold tabular-nums">{entry.total}</span>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card className="border bg-white shadow-sm dark:bg-[color:var(--bg-surface)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="size-5" />
              <span className="flex-1">{filteredLogs.length} registro(s)</span>
            </CardTitle>
            <div className="text-xs text-muted-foreground">
              Últimos 500 registros da empresa. Clique numa linha para ver o que mudou.
            </div>
          </CardHeader>
          <CardContent>
            {logs.isLoading ? (
              <StateBlock type="loading" title="Carregando auditoria" />
            ) : logs.isError ? (
              <StateBlock type="error" title="Erro ao carregar auditoria" description={logs.error.message} />
            ) : filteredLogs.length === 0 ? (
              <StateBlock title="Nenhum registro encontrado" description="Ajuste os filtros." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="w-6 px-2 py-3" />
                      <th className="px-3 py-3 font-medium">Data / hora</th>
                      <th className="px-3 py-3 font-medium">Ação</th>
                      <th className="px-3 py-3 font-medium">Entidade</th>
                      <th className="px-3 py-3 font-medium">Usuário</th>
                      <th className="px-3 py-3 font-medium">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.slice(0, limit).map((log) => {
                      const open = expanded === log.id
                      const reason = auditReason(log.new_value)
                      return (
                        <Fragment key={log.id}>
                          <tr
                            className="cursor-pointer border-b hover:bg-slate-50 dark:hover:bg-slate-800"
                            onClick={() => setExpanded(open ? null : log.id)}
                          >
                            <td className="px-2 py-3 text-muted-foreground">
                              {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatDateTimeBR(log.created_at)}</td>
                            <td className="px-3 py-3 font-medium">{labelFor(actionLabels, log.action)}</td>
                            <td className="px-3 py-3 text-muted-foreground">{labelFor(entityLabels, log.entity_type)}</td>
                            <td className="px-3 py-3">{log.user_profiles?.name ?? (log.user_id ? "—" : "Sistema")}</td>
                            <td className="max-w-64 truncate px-3 py-3 text-xs text-muted-foreground" title={reason ?? undefined}>
                              {reason ?? "—"}
                            </td>
                          </tr>
                          {open ? (
                            <tr className="border-b bg-slate-50/60 dark:bg-slate-800/40">
                              <td />
                              <td colSpan={5} className="px-3 py-3">
                                {renderDetails(log)}
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
                {filteredLogs.length > limit ? (
                  <div className="pt-3 text-center">
                    <Button type="button" variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                      Mostrar mais ({filteredLogs.length - limit} restantes)
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
