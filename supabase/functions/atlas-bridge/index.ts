// Ponte para o app Atlas (assistente pessoal) ler e escrever no Unyx.
//
// Autenticação: header x-atlas-token com o código pessoal gerado em Configurações > Atlas
// (tabela atlas_bridge_tokens, só o hash). O código vale pelo perfil que o gerou: tudo é filtrado
// pela empresa desse perfil e, para quem não é owner/admin, pela filial dele. Escritas entram no
// audit_logs com a origem "atlas". Deploy com verify_jwt = false (o código não é um JWT).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.105.1"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-atlas-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

type Row = Record<string, any>
type Profile = { id: string; organization_id: string; branch_id: string | null; role: string; name: string }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } })
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("")
}

function todaySP() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
}

function dayRange(date: string) {
  // Brasil sem horário de verão desde 2019: -03:00 fixo.
  return { start: `${date}T00:00:00-03:00`, end: `${date}T23:59:59.999-03:00` }
}

function validDate(value: unknown) {
  const s = typeof value === "string" ? value.trim() : ""
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : todaySP()
}

function text(value: unknown, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function money(n: number) {
  return Math.round(n * 100) / 100
}

function rows<T = Row>(result: { data: T[] | null; error: { message: string } | null }, label: string): T[] {
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  return result.data ?? []
}

const WIDE_ROLES = new Set(["owner", "admin"])
const DELIVERY_OPEN = ["pending", "preparing", "ready_for_dispatch", "out_for_delivery"]
const DELIVERY_ALL = [...DELIVERY_OPEN, "delivered", "failed", "cancelled"]
const SCHEDULE_STATUS = ["scheduled", "working", "on_break", "returned", "finished", "absent", "day_off", "cancelled", "banked_hours"]
const SCHEDULE_NO_TIMES = new Set(["absent", "day_off", "cancelled", "banked_hours"])

function hhmm(value: unknown) {
  const m = (typeof value === "string" ? value.trim() : "").match(/^(\d{1,2})(?::|h)?(\d{2})?$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`
}

const DELIVERY_STAMP: Record<string, string> = {
  out_for_delivery: "dispatched_at",
  delivered: "delivered_at",
  cancelled: "cancelled_at",
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405)

  const token = request.headers.get("x-atlas-token")?.trim() ?? ""
  if (!/^unyx_[0-9a-f]{48}$/.test(token)) return json({ error: "invalid_token" }, 401)

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  })

  const tokenRow = await supabase
    .from("atlas_bridge_tokens")
    .select("id, user_profile_id")
    .eq("token_hash", await sha256Hex(token))
    .is("revoked_at", null)
    .maybeSingle()
  if (tokenRow.error || !tokenRow.data) return json({ error: "invalid_token" }, 401)

  const profileRow = await supabase
    .from("user_profiles")
    .select("id, organization_id, branch_id, role, name, active")
    .eq("id", tokenRow.data.user_profile_id)
    .maybeSingle()
  if (profileRow.error || !profileRow.data?.active) return json({ error: "invalid_token" }, 401)
  const profile = profileRow.data as Profile

  await supabase.from("atlas_bridge_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", tokenRow.data.id)

  let body: Row
  try {
    body = await request.json()
  } catch {
    return json({ error: "invalid_body" }, 400)
  }
  const action = text(body.action, 40)
  const args: Row = body.args && typeof body.args === "object" ? body.args : {}

  try {
    const bridge = new Bridge(supabase, profile)
    const branchId = await bridge.branchScope(args.filial)
    const result = await bridge.run(action, args, branchId)
    if (result === undefined) return json({ error: "unknown_action" }, 404)
    return json({ ok: true, data: result })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return json({ error: "action_failed", message }, 400)
  }
})

class Bridge {
  constructor(private db: ReturnType<typeof createClient>, private profile: Profile) {}

  private get org() {
    return this.profile.organization_id
  }

  /** Filial por nome (só owner/admin escolhe); demais perfis ficam na própria filial. */
  async branchScope(requested: unknown): Promise<string | null> {
    if (!WIDE_ROLES.has(this.profile.role)) return this.profile.branch_id
    const name = text(requested, 120)
    if (!name) return null
    const branches = rows(
      await this.db.from("branches").select("id, name").eq("organization_id", this.org).ilike("name", `%${name}%`).limit(2),
      "filiais",
    )
    if (branches.length === 0) throw new Error(`Filial "${name}" não encontrada`)
    return branches[0].id
  }

  private scoped(query: any, branchId: string | null) {
    return branchId ? query.eq("branch_id", branchId) : query
  }

  async run(action: string, args: Row, branchId: string | null): Promise<unknown> {
    switch (action) {
      case "perfil":
        return this.perfil()
      case "resumo":
        return this.resumo(branchId)
      case "vendas":
        return this.vendas(validDate(args.data), branchId)
      case "caixa":
        return this.caixa(branchId)
      case "escala":
        return this.escala(validDate(args.data), branchId, args.ate, text(args.colaborador, 120))
      case "colaboradores":
        return this.colaboradores(text(args.busca, 120), args.inativos === true, branchId)
      case "criar_colaborador":
        return this.criarColaborador(args, branchId)
      case "criar_escala":
        return this.criarEscala(args, branchId)
      case "editar_colaborador":
        return this.editarColaboradores(args, branchId)
      case "presenca":
        return this.presenca(branchId)
      case "entregas":
        return this.entregas(text(args.status, 40), branchId)
      case "checklists":
        return this.checklists(branchId)
      case "comunicados":
        return this.comunicados(branchId)
      case "notas":
        return this.notas(branchId)
      case "filas":
        return this.filas(branchId)
      case "criar_comunicado":
        return this.criarComunicado(args, branchId)
      case "criar_nota":
        return this.criarNota(args, branchId)
      case "resolver_nota":
        return this.resolverNota(text(args.id, 40), branchId)
      case "atualizar_entrega":
        return this.atualizarEntrega(text(args.id, 40), text(args.status, 40), branchId)
      default:
        return undefined
    }
  }

  private async perfil() {
    const [org, branches] = await Promise.all([
      this.db.from("organizations").select("name").eq("id", this.org).maybeSingle(),
      this.db.from("branches").select("name, active").eq("organization_id", this.org).order("name"),
    ])
    return {
      nome: this.profile.name,
      cargo: this.profile.role,
      empresa: org.data?.name ?? null,
      filiais: (branches.data ?? []).filter((b: Row) => b.active).map((b: Row) => b.name),
      escopo: WIDE_ROLES.has(this.profile.role) ? "todas as filiais" : "apenas a própria filial",
    }
  }

  private async resumo(branchId: string | null) {
    const today = todaySP()
    const [vendas, caixa, escala, presenca, entregas, notas, filas, checklists] = await Promise.all([
      this.vendas(today, branchId),
      this.caixa(branchId),
      this.escala(today, branchId),
      this.presenca(branchId),
      this.entregas("", branchId),
      this.notas(branchId),
      this.filas(branchId),
      this.checklists(branchId),
    ])
    return {
      data: today,
      vendas: { total: vendas.total, quantidade: vendas.quantidade, ticket_medio: vendas.ticket_medio },
      caixas_abertos: caixa.abertos.length,
      escalados_hoje: escala.quantidade,
      atrasados: presenca.atrasados,
      entregas_em_aberto: entregas.quantidade,
      notas_urgentes: notas.itens.filter((n: Row) => n.prioridade === "urgent" || n.prioridade === "high").length,
      notas_abertas: notas.itens.length,
      filas_abertas: filas.itens.length,
      checklists_pendentes: checklists.pendentes.length,
    }
  }

  private async vendas(date: string, branchId: string | null) {
    const { start, end } = dayRange(date)
    const list = rows(
      await this.scoped(
        this.db
          .from("sales")
          .select("total_amount, status, branch_id, branches(name)")
          .eq("organization_id", this.org)
          .gte("sold_at", start)
          .lte("sold_at", end)
          .limit(5000),
        branchId,
      ),
      "vendas",
    )
    const done = list.filter((s) => s.status === "completed")
    const total = done.reduce((sum, s) => sum + Number(s.total_amount ?? 0), 0)
    const porFilial: Record<string, { total: number; quantidade: number }> = {}
    for (const s of done) {
      const name = s.branches?.name ?? "Sem filial"
      porFilial[name] ??= { total: 0, quantidade: 0 }
      porFilial[name].total = money(porFilial[name].total + Number(s.total_amount ?? 0))
      porFilial[name].quantidade++
    }
    return {
      data: date,
      total: money(total),
      quantidade: done.length,
      ticket_medio: done.length ? money(total / done.length) : 0,
      canceladas: list.filter((s) => s.status === "cancelled" || s.status === "refunded").length,
      por_filial: porFilial,
    }
  }

  private async caixa(branchId: string | null) {
    const list = rows(
      await this.scoped(
        this.db
          .from("cash_sessions")
          .select("opened_at, initial_amount, expected_amount, branches(name), operational_posts(name), employees(name), user_profiles!user_profile_id(name)")
          .eq("organization_id", this.org)
          .eq("status", "open")
          .order("opened_at")
          .limit(50),
        branchId,
      ),
      "caixa",
    )
    return {
      abertos: list.map((c) => ({
        filial: c.branches?.name ?? null,
        posto: c.operational_posts?.name ?? null,
        operador: c.employees?.name ?? c.user_profiles?.name ?? null,
        aberto_em: c.opened_at,
        valor_inicial: Number(c.initial_amount ?? 0),
        valor_esperado: Number(c.expected_amount ?? 0),
      })),
    }
  }

  private async escala(date: string, branchId: string | null, until?: unknown, employeeName?: string) {
    const end = typeof until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(until) && until >= date ? until : date
    if ((Date.parse(end) - Date.parse(date)) / 86400_000 > 31) throw new Error("Período máximo de 31 dias")
    let query = this.scoped(
      this.db
        .from("schedules")
        .select("id, work_date, start_time, break_start, break_end, end_time, status, notes, branches(name), employees!inner(id, name, role, sectors(name))")
        .eq("organization_id", this.org)
        .gte("work_date", date)
        .lte("work_date", end)
        .order("work_date")
        .order("start_time", { ascending: true, nullsFirst: false })
        .limit(500),
      branchId,
    )
    if (employeeName) query = query.ilike("employees.name", `%${employeeName}%`)
    const list = rows(await query, "escala")
    return {
      data: date,
      ate: end,
      quantidade: list.length,
      itens: list.map((s) => ({
        id: s.id,
        dia: s.work_date,
        obs: s.notes ?? null,
        colaborador: s.employees?.name ?? null,
        funcao: s.employees?.role ?? null,
        setor: s.employees?.sectors?.name ?? null,
        filial: s.branches?.name ?? null,
        entrada: s.start_time,
        intervalo: s.break_start ? `${s.break_start}-${s.break_end ?? "?"}` : null,
        saida: s.end_time,
        status: s.status,
      })),
    }
  }

  private async presenca(branchId: string | null) {
    const list = rows(
      await this.scoped(
        this.db
          .from("operational_status")
          .select("current_status, delay_minutes, status_reason, updated_at, branches(name), employees(name), schedules(work_date, start_time, end_time)")
          .eq("organization_id", this.org)
          .order("priority_level", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(150),
        branchId,
      ),
      "presença",
    )
    const today = todaySP()
    const current = list.filter((s) => !s.schedules?.work_date || s.schedules.work_date === today)
    const itens = current.map((s) => ({
      colaborador: s.employees?.name ?? null,
      filial: s.branches?.name ?? null,
      status: s.current_status,
      atraso_min: s.delay_minutes ?? 0,
      motivo: s.status_reason ?? null,
      turno: s.schedules ? `${s.schedules.start_time ?? "?"}-${s.schedules.end_time ?? "?"}` : null,
    }))
    return { atrasados: itens.filter((i) => Number(i.atraso_min) > 0).length, itens }
  }

  private async entregas(status: string, branchId: string | null) {
    const wanted = DELIVERY_ALL.includes(status) ? [status] : DELIVERY_OPEN
    const list = rows(
      await this.scoped(
        this.db
          .from("delivery_orders")
          .select("id, status, priority, customer_name, address_line, address_number, neighborhood, total_amount, payment_status, scheduled_for, estimated_delivery_at, courier_name, created_at, branches(name)")
          .eq("organization_id", this.org)
          .in("status", wanted)
          .order("created_at", { ascending: false })
          .limit(60),
        branchId,
      ),
      "entregas",
    )
    return {
      quantidade: list.length,
      itens: list.map((d) => ({
        id: d.id,
        status: d.status,
        urgente: d.priority === "urgent",
        cliente: d.customer_name,
        endereco: [d.address_line, d.address_number, d.neighborhood].filter(Boolean).join(", "),
        total: Number(d.total_amount ?? 0),
        pagamento: d.payment_status,
        entregador: d.courier_name,
        previsto: d.estimated_delivery_at ?? d.scheduled_for,
        filial: d.branches?.name ?? null,
        criado_em: d.created_at,
      })),
    }
  }

  private async checklists(branchId: string | null) {
    const { start } = dayRange(todaySP())
    const procedures = rows(
      await this.db
        .from("checklist_procedures")
        .select("id, title, branch_id, frequency, branches(name)")
        .eq("organization_id", this.org)
        .eq("active", true)
        .eq("frequency", "daily")
        .limit(200),
      "checklists",
    ).filter((p) => !branchId || !p.branch_id || p.branch_id === branchId)
    const runs = rows(
      await this.scoped(
        this.db
          .from("checklist_runs")
          .select("procedure_id, status, completed_at")
          .eq("organization_id", this.org)
          .gte("created_at", start)
          .limit(500),
        branchId,
      ),
      "execuções",
    )
    const done = new Set(runs.filter((r) => r.status === "completed").map((r) => r.procedure_id))
    return {
      feitos: procedures.filter((p) => done.has(p.id)).map((p) => p.title),
      pendentes: procedures.filter((p) => !done.has(p.id)).map((p) => ({ titulo: p.title, filial: p.branches?.name ?? "todas" })),
    }
  }

  private async comunicados(branchId: string | null) {
    let query = this.db
      .from("comms_posts")
      .select("id, title, content, pinned, created_at, branches(name), user_profiles!author_id(name)")
      .eq("organization_id", this.org)
      .order("created_at", { ascending: false })
      .limit(15)
    if (branchId) query = query.or(`branch_id.is.null,branch_id.eq.${branchId}`)
    const list = rows(await query, "comunicados")
    return {
      itens: list.map((p) => ({
        id: p.id,
        titulo: p.title,
        texto: String(p.content ?? "").slice(0, 400),
        fixado: p.pinned,
        autor: p.user_profiles?.name ?? null,
        filial: p.branches?.name ?? "todas",
        em: p.created_at,
      })),
    }
  }

  private async notas(branchId: string | null) {
    let query = this.db
      .from("operational_notes")
      .select("id, title, content, category, priority, status, due_at, created_at, branches(name)")
      .eq("organization_id", this.org)
      .eq("active", true)
      .in("status", ["open", "in_review"])
      .order("created_at", { ascending: false })
      .limit(40)
    if (branchId) query = query.or(`branch_id.is.null,branch_id.eq.${branchId}`)
    const list = rows(await query, "notas")
    return {
      itens: list.map((n) => ({
        id: n.id,
        titulo: n.title,
        texto: String(n.content ?? "").slice(0, 300),
        categoria: n.category,
        prioridade: n.priority,
        status: n.status,
        prazo: n.due_at,
        filial: n.branches?.name ?? "todas",
      })),
    }
  }

  private async filas(branchId: string | null) {
    const list = rows(
      await this.scoped(
        this.db
          .from("operational_queue")
          .select("title, queue_type, severity, status, customer_count, wait_minutes, created_at, branches(name), operational_posts(name)")
          .eq("organization_id", this.org)
          .in("status", ["open", "monitoring"])
          .order("created_at", { ascending: false })
          .limit(30),
        branchId,
      ),
      "filas",
    )
    return {
      itens: list.map((q) => ({
        titulo: q.title,
        tipo: q.queue_type,
        gravidade: q.severity,
        clientes: q.customer_count,
        espera_min: q.wait_minutes,
        posto: q.operational_posts?.name ?? null,
        filial: q.branches?.name ?? null,
      })),
    }
  }

  private async colaboradores(busca: string, inativos: boolean, branchId: string | null) {
    let query = this.scoped(
      this.db
        .from("employees")
        .select("id, name, role, phone, active, created_at, branches(name), sectors(name)")
        .eq("organization_id", this.org)
        .order("name")
        .limit(300),
      branchId,
    )
    if (!inativos) query = query.eq("active", true)
    if (busca) query = query.ilike("name", `%${busca.replace(/[%,()]/g, " ")}%`)
    const list = rows(await query, "colaboradores")
    return {
      quantidade: list.length,
      itens: list.map((e) => ({
        id: e.id,
        nome: e.name,
        funcao: e.role,
        telefone: e.phone,
        ativo: e.active,
        filial: e.branches?.name ?? null,
        setor: e.sectors?.name ?? null,
      })),
    }
  }

  /** Filial para criar algo: a escolhida, a do perfil ou a única ativa da empresa. */
  private async branchForCreate(branchId: string | null): Promise<string> {
    if (branchId) return branchId
    if (this.profile.branch_id) return this.profile.branch_id
    const branches = rows(
      await this.db.from("branches").select("id, name").eq("organization_id", this.org).eq("active", true).limit(10),
      "filiais",
    )
    if (branches.length === 1) return branches[0].id
    throw new Error(`Informe a filial (${branches.map((b) => b.name).join(", ")})`)
  }

  private async criarColaborador(args: Row, branchId: string | null) {
    const name = text(args.nome, 160)
    if (!name) throw new Error("Informe o nome do colaborador")
    const branch = await this.branchForCreate(branchId)
    let sectorId: string | null = null
    const sectorName = text(args.setor, 120)
    if (sectorName) {
      const sectors = rows(
        await this.db.from("sectors").select("id, name").eq("organization_id", this.org).eq("branch_id", branch).ilike("name", `%${sectorName}%`).limit(2),
        "setores",
      )
      if (sectors.length === 0) throw new Error(`Setor "${sectorName}" não encontrado nessa filial`)
      sectorId = sectors[0].id
    }
    const document = text(args.documento, 40).replace(/\D/g, "") || null
    if (document) {
      const dup = rows(
        await this.db.from("employees").select("name").eq("organization_id", this.org).eq("document", document).limit(1),
        "documento",
      )
      if (dup.length) throw new Error(`Já existe colaborador com esse documento (${dup[0].name})`)
    }
    const inserted = await this.db
      .from("employees")
      .insert({
        organization_id: this.org,
        branch_id: branch,
        sector_id: sectorId,
        name,
        role: text(args.funcao, 80) || null,
        phone: text(args.telefone, 40) || null,
        document,
        notes: text(args.observacao, 500) || null,
      })
      .select("*, branches(name), sectors(name)")
      .single()
    if (inserted.error) throw new Error(inserted.error.message)
    await this.audit("employee_created", "employees", inserted.data.id, branch, null, inserted.data)
    return {
      id: inserted.data.id,
      nome: name,
      funcao: inserted.data.role,
      filial: inserted.data.branches?.name ?? null,
      setor: inserted.data.sectors?.name ?? null,
    }
  }

  private async findEmployee(nameOrId: string, branchId: string | null, includeInactive = false) {
    if (!nameOrId) throw new Error("Informe o colaborador")
    let query = this.scoped(
      this.db.from("employees").select("*").eq("organization_id", this.org).limit(5),
      branchId,
    )
    if (!includeInactive) query = query.eq("active", true)
    query = /^[0-9a-f-]{36}$/.test(nameOrId) ? query.eq("id", nameOrId) : query.ilike("name", `%${nameOrId.replace(/[%,()]/g, " ")}%`)
    const found = rows(await query, "colaborador")
    if (found.length === 0) throw new Error(`Colaborador "${nameOrId}" não encontrado`)
    const exact = found.filter((e) => e.name.toLowerCase() === nameOrId.toLowerCase())
    if (found.length > 1 && exact.length !== 1) {
      throw new Error(`Mais de um colaborador com "${nameOrId}": ${found.map((e) => e.name).join(", ")}`)
    }
    return exact[0] ?? found[0]
  }

  /** Um ou vários (itens[], até 60): nome, função, setor, telefone, documento, ativo, filial. */
  private async editarColaboradores(args: Row, branchId: string | null) {
    const items: Row[] = Array.isArray(args.itens) ? args.itens.slice(0, 60) : [args]
    const done: Row[] = []
    const failed: Row[] = []
    for (const item of items) {
      const who = text(item.colaborador ?? item.id, 120)
      try {
        const employee = await this.findEmployee(who, branchId, true)
        const patch: Row = {}
        if (text(item.nome, 160)) patch.name = text(item.nome, 160)
        if (item.funcao !== undefined) patch.role = text(item.funcao, 80) || null
        if (item.telefone !== undefined) patch.phone = text(item.telefone, 40) || null
        if (item.observacao !== undefined) patch.notes = text(item.observacao, 500) || null
        if (typeof item.ativo === "boolean") patch.active = item.ativo
        if (item.documento !== undefined) {
          const document = text(item.documento, 40).replace(/\D/g, "") || null
          if (document) {
            const dup = rows(
              await this.db.from("employees").select("name").eq("organization_id", this.org).eq("document", document).neq("id", employee.id).limit(1),
              "documento",
            )
            if (dup.length) throw new Error(`documento já usado por ${dup[0].name}`)
          }
          patch.document = document
        }
        let branch = employee.branch_id
        if (text(item.filial, 120) && WIDE_ROLES.has(this.profile.role)) {
          branch = (await this.branchScope(item.filial)) ?? branch
          patch.branch_id = branch
        }
        if (item.setor !== undefined) {
          const sectorName = text(item.setor, 120)
          if (!sectorName) {
            patch.sector_id = null
          } else {
            const sectors = rows(
              await this.db.from("sectors").select("id").eq("organization_id", this.org).eq("branch_id", branch).ilike("name", `%${sectorName}%`).limit(1),
              "setores",
            )
            if (!sectors.length) throw new Error(`setor "${sectorName}" não existe nessa filial`)
            patch.sector_id = sectors[0].id
          }
        } else if (patch.branch_id && patch.branch_id !== employee.branch_id) {
          patch.sector_id = null
        }
        if (Object.keys(patch).length === 0) throw new Error("nada para mudar")
        const updated = await this.db.from("employees").update(patch).eq("id", employee.id).eq("organization_id", this.org)
        if (updated.error) throw new Error(updated.error.message)
        const old: Row = {}
        for (const k of Object.keys(patch)) old[k] = employee[k]
        await this.audit("employee_updated", "employees", employee.id, branch, old, patch)
        done.push({ colaborador: employee.name, mudou: Object.keys(patch) })
      } catch (error) {
        failed.push({ colaborador: who, erro: error instanceof Error ? error.message : String(error) })
      }
    }
    return { atualizados: done.length, itens: done, falhas: failed }
  }

  private async criarEscala(args: Row, branchId: string | null) {
    const employee = await this.findEmployee(text(args.colaborador, 120), branchId)
    const status = SCHEDULE_STATUS.includes(args.status) ? args.status : "scheduled"
    const raw = Array.isArray(args.datas) ? args.datas : [args.data]
    const dates = [...new Set(raw.map((d: unknown) => text(d, 10)).filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].slice(0, 31) as string[]
    if (dates.length === 0) throw new Error("Informe a data (YYYY-MM-DD) ou a lista de datas")
    const clears = SCHEDULE_NO_TIMES.has(status)
    const times = {
      start_time: clears ? null : hhmm(args.entrada),
      break_start: clears ? null : hhmm(args.intervalo_inicio),
      break_end: clears ? null : hhmm(args.intervalo_fim),
      end_time: clears ? null : hhmm(args.saida),
    }
    if (!clears && (!times.start_time || !times.end_time)) throw new Error("Informe entrada e saída (HH:MM)")
    const ordered = [times.start_time, times.break_start, times.break_end, times.end_time].filter(Boolean) as string[]
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i] <= ordered[i - 1]) throw new Error("Horários fora de ordem: entrada < intervalo < retorno < saída")
    }
    const existing = rows(
      await this.db.from("schedules").select("id, work_date, scale_confirmation_locked").eq("employee_id", employee.id).in("work_date", dates),
      "escalas existentes",
    )
    const replace = args.substituir === true
    if (existing.length && !replace) {
      throw new Error(`${employee.name} já tem escala em ${existing.map((e) => e.work_date).join(", ")}; peça para substituir`)
    }
    if (existing.some((e) => e.scale_confirmation_locked)) throw new Error("Há escala confirmada e travada nessas datas")
    const notes = text(args.observacao, 500) || null
    const done: string[] = []
    for (const day of dates) {
      const old = existing.find((e) => e.work_date === day)
      const row = { ...times, status, notes }
      const result = old
        ? await this.db.from("schedules").update(row).eq("id", old.id).select("id").single()
        : await this.db
            .from("schedules")
            .insert({ ...row, organization_id: this.org, branch_id: employee.branch_id, employee_id: employee.id, work_date: day })
            .select("id")
            .single()
      if (result.error) throw new Error(`${day}: ${result.error.message}`)
      await this.audit(old ? "schedule_updated" : "schedule_created", "schedules", result.data.id, employee.branch_id, old ? { id: old.id } : null, { work_date: day, status, ...times })
      done.push(day)
    }
    return { colaborador: employee.name, datas: done, status, ...times, substituidas: existing.length }
  }

  private async audit(action: string, entityType: string, entityId: string | null, branchId: string | null, oldValue: unknown, newValue: unknown) {
    await this.db.from("audit_logs").insert({
      organization_id: this.org,
      branch_id: branchId,
      user_id: this.profile.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_value: oldValue ?? null,
      new_value: { ...(newValue as Row ?? {}), origem: "atlas" },
    })
  }

  private async criarComunicado(args: Row, branchId: string | null) {
    const title = text(args.titulo, 160)
    const content = text(args.texto, 4000)
    if (!title || !content) throw new Error("Informe título e texto do comunicado")
    const inserted = await this.db
      .from("comms_posts")
      .insert({
        organization_id: this.org,
        branch_id: branchId,
        author_id: this.profile.id,
        title,
        content,
        pinned: args.fixar === true,
      })
      .select("id")
      .single()
    if (inserted.error) throw new Error(inserted.error.message)
    await this.audit("comms_post_created", "comms_post", inserted.data.id, branchId, null, { title })
    return { id: inserted.data.id, titulo: title, filial: branchId ? "filial escolhida" : "todas" }
  }

  private async criarNota(args: Row, branchId: string | null) {
    const title = text(args.titulo, 160)
    const content = text(args.texto, 4000) || title
    if (!title) throw new Error("Informe o título da nota")
    const priority = ["low", "normal", "high", "urgent"].includes(args.prioridade) ? args.prioridade : "normal"
    const due = typeof args.prazo === "string" && /^\d{4}-\d{2}-\d{2}/.test(args.prazo) ? args.prazo : null
    const inserted = await this.db
      .from("operational_notes")
      .insert({
        organization_id: this.org,
        branch_id: branchId,
        created_by: this.profile.id,
        title,
        content,
        category: text(args.categoria, 60) || null,
        priority,
        status: "open",
        due_at: due,
      })
      .select("id")
      .single()
    if (inserted.error) throw new Error(inserted.error.message)
    await this.audit("operational_note_created", "operational_note", inserted.data.id, branchId, null, { title, priority })
    return { id: inserted.data.id, titulo: title, prioridade: priority }
  }

  private async resolverNota(id: string, branchId: string | null) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Informe o id da nota")
    let query = this.db
      .from("operational_notes")
      .update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: this.profile.id })
      .eq("organization_id", this.org)
      .eq("id", id)
    if (branchId) query = query.or(`branch_id.is.null,branch_id.eq.${branchId}`)
    const updated = await query.select("id, title, branch_id")
    if (updated.error) throw new Error(updated.error.message)
    if (!updated.data?.length) throw new Error("Nota não encontrada")
    await this.audit("operational_note_resolved", "operational_note", id, updated.data[0].branch_id, null, { status: "resolved" })
    return { id, titulo: updated.data[0].title, status: "resolved" }
  }

  private async atualizarEntrega(id: string, status: string, branchId: string | null) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Informe o id da entrega")
    if (!DELIVERY_ALL.includes(status)) throw new Error(`Status inválido; use: ${DELIVERY_ALL.join(", ")}`)
    const current = await this.scoped(
      this.db.from("delivery_orders").select("id, status, branch_id, customer_name").eq("organization_id", this.org).eq("id", id),
      branchId,
    ).maybeSingle()
    if (current.error) throw new Error(current.error.message)
    if (!current.data) throw new Error("Entrega não encontrada")
    const patch: Row = { status }
    const stamp = DELIVERY_STAMP[status]
    if (stamp) patch[stamp] = new Date().toISOString()
    const updated = await this.db.from("delivery_orders").update(patch).eq("id", id).eq("organization_id", this.org)
    if (updated.error) throw new Error(updated.error.message)
    await this.audit("delivery_status_changed", "delivery_order", id, current.data.branch_id, { status: current.data.status }, { status })
    return { id, cliente: current.data.customer_name, de: current.data.status, para: status }
  }
}
