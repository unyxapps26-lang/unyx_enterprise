// Consultas dos relatórios: sempre por período e sem o corte de 1000 linhas do servidor.
import { fetchAllPages } from "@/lib/fetchAllPages"
import { supabase } from "@/lib/supabase"
import type {
  AuditLog,
  CashMovement,
  CashSession,
  ChecklistRun,
  Customer,
  DeliveryOrder,
  FiscalDocument,
  OperationalBreak,
  OperationalFormResponse,
  PosCashMovement,
  PostAllocation,
  Product,
  ProductionOrder,
  ProductVariant,
  Sale,
  SaleItem,
  SalePayment,
} from "@/types/domain"
import type {
  FinanceEntry,
  Payable,
  PurchaseOrder,
  Receivable,
  SaleReturn,
  StockLot,
  StockMovement,
} from "@/services/erpApi"

export interface ReportScope {
  organizationId: string
  branchId: string | null
  /** Datas locais AAAA-MM-DD, inclusivas. */
  from: string
  to: string
}

export type ReportSale = Sale & {
  sale_items?: SaleItem[] | null
  sale_payments?: SalePayment[] | null
}

/** Início e fim do período no fuso de quem consulta, em ISO (UTC). */
export function scopeBounds(scope: Pick<ReportScope, "from" | "to">) {
  return {
    start: new Date(`${scope.from}T00:00:00`).toISOString(),
    end: new Date(`${scope.to}T23:59:59.999`).toISOString(),
  }
}

// Tabela que ainda não existe nesta instalação: o relatório fica vazio em vez de quebrar.
function isMissingTable(error: unknown) {
  const code = (error as { code?: string } | null)?.code
  return code === "42P01" || code === "PGRST205"
}

async function optional<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load()
  } catch (error) {
    if (isMissingTable(error)) return []
    throw error
  }
}

type Filterable = {
  eq: (column: string, value: string) => Filterable
  or: (filters: string) => Filterable
  gte: (column: string, value: string) => Filterable
  lte: (column: string, value: string) => Filterable
  order: (column: string, options?: { ascending?: boolean }) => Filterable
  range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>
}

/** Lista uma tabela inteira do período, filtrando empresa, filial e a coluna de data. */
function listInRange<T>(
  table: string,
  select: string,
  dateColumn: string,
  scope: ReportScope,
  options: {
    /** A tabela não tem filial (vale para a empresa toda). */
    noBranch?: boolean
    /** A coluna é uma data (sem hora): compara direto com AAAA-MM-DD. */
    dateOnly?: boolean
  } = {}
) {
  const bounds = scopeBounds(scope)
  const start = options.dateOnly ? scope.from : bounds.start
  const end = options.dateOnly ? scope.to : bounds.end
  return optional(() =>
    fetchAllPages<T>((from, to) => {
      let query = supabase.from(table).select(select) as unknown as Filterable
      query = query.eq("organization_id", scope.organizationId)
      if (scope.branchId && !options.noBranch) query = query.eq("branch_id", scope.branchId)
      return query
        .gte(dateColumn, start)
        .lte(dateColumn, end)
        .order(dateColumn, { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    })
  )
}

/** Cadastro inteiro (sem período). Itens sem filial valem para todas. */
function listCatalog<T>(table: string, select: string, scope: Pick<ReportScope, "organizationId" | "branchId">, sharedAcrossBranches = true) {
  return optional(() =>
    fetchAllPages<T>((from, to) => {
      let query = supabase.from(table).select(select) as unknown as Filterable
      query = query.eq("organization_id", scope.organizationId)
      if (scope.branchId) {
        query = sharedAcrossBranches
          ? query.or(`branch_id.is.null,branch_id.eq.${scope.branchId}`)
          : query.eq("branch_id", scope.branchId)
      }
      return query.order("id", { ascending: true }).range(from, to)
    })
  )
}

export function listReportSales(scope: ReportScope) {
  return listInRange<ReportSale>(
    "sales",
    "*, operational_posts(name, type), user_profiles!user_profile_id(name), customers(customer_code, name, phone), sale_items(*), sale_payments(*)",
    "sold_at",
    scope
  )
}

export function listReportCashSessions(scope: ReportScope) {
  return listInRange<CashSession>(
    "cash_sessions",
    "*, operational_posts(name, type), user_profiles!user_profile_id(name), employees(name)",
    "opened_at",
    scope
  )
}

export function listReportPosCashMovements(scope: ReportScope) {
  return listInRange<PosCashMovement>(
    "pos_cash_movements",
    "*, user_profiles!created_by(name)",
    "occurred_at",
    scope
  )
}

/** Sangrias e trocos confirmados pelo fiscal no mapa de caixas. */
export function listReportFloorCashMovements(scope: ReportScope) {
  return listInRange<CashMovement>(
    "cash_movements",
    "*, operational_posts(name, type), employees(name)",
    "created_at",
    scope
  )
}

export function listReportFiscalDocuments(scope: ReportScope) {
  return listInRange<FiscalDocument>(
    "fiscal_documents",
    "*, branches(name), sales(id, customer_name, total_amount, sold_at), user_profiles!created_by(name)",
    "created_at",
    scope
  )
}

export function listReportProducts(scope: Pick<ReportScope, "organizationId" | "branchId">) {
  return listCatalog<Product>("products", "*", scope)
}

export async function listReportVariants(scope: Pick<ReportScope, "organizationId">) {
  return optional(() =>
    fetchAllPages<ProductVariant>((from, to) =>
      supabase
        .from("product_variants")
        .select("*")
        .eq("organization_id", scope.organizationId)
        .order("id", { ascending: true })
        .range(from, to)
    )
  )
}

export function listReportCustomers(scope: Pick<ReportScope, "organizationId" | "branchId">) {
  return listCatalog<Customer>("customers", "*", scope)
}

export type CustomerPurchase = Pick<Sale, "customer_id" | "sold_at" | "total_amount" | "status">

/** Compras com cliente identificado no período (só os campos para ranking e última compra). */
export function listReportCustomerPurchases(scope: ReportScope) {
  return listInRange<CustomerPurchase>(
    "sales",
    "id, customer_id, sold_at, total_amount, status",
    "sold_at",
    scope
  ).then((rows) => rows.filter((row) => row.customer_id && row.status === "completed"))
}

export function listReportDeliveries(scope: ReportScope) {
  return listInRange<DeliveryOrder>(
    "delivery_orders",
    "*, branches(name), customers(name, phone), employees!assigned_employee_id(name)",
    "created_at",
    scope
  )
}

export function listReportProductionOrders(scope: ReportScope) {
  return listInRange<ProductionOrder>(
    "production_orders",
    "*, branches(name), customers(customer_code, name, phone), production_order_items(*)",
    "ordered_at",
    scope
  )
}

export function listReportBreaks(scope: ReportScope) {
  return listInRange<OperationalBreak>(
    "operational_breaks",
    "*, operational_posts(name), employees(name, sectors(name))",
    "planned_start",
    scope
  )
}

export function listReportAllocations(scope: ReportScope) {
  return listInRange<PostAllocation>(
    "post_allocations",
    "*, operational_posts(name, type), employees(name, sectors(name))",
    "started_at",
    scope
  )
}

export function listReportChecklistRuns(scope: ReportScope) {
  return listInRange<ChecklistRun>(
    "checklist_runs",
    "*, checklist_procedures(title, category, requires_approval, due_time), branches(name), user_profiles!user_id(name)",
    "created_at",
    scope
  )
}

export function listReportFormResponses(scope: ReportScope) {
  return listInRange<OperationalFormResponse>(
    "operational_form_responses",
    "*, operational_forms(title, category), branches(name), user_profiles!user_id(name)",
    "submitted_at",
    scope
  )
}

export function listReportAuditLogs(scope: ReportScope) {
  return listInRange<AuditLog>("audit_logs", "*, user_profiles!user_id(name)", "created_at", scope)
}

// ---------------------------------------------------------------- ERP (financeiro, estoque, compras)

/** Contas a receber com vencimento no período. */
export function listReportReceivables(scope: ReportScope) {
  return listInRange<Receivable>("receivables", "*, customers(name, customer_code)", "due_date", scope, { dateOnly: true })
}

/** Todas as contas a receber em aberto (para crédito em uso e inadimplência). */
export function listReportOpenReceivables(scope: Pick<ReportScope, "organizationId" | "branchId">) {
  return optional(() =>
    fetchAllPages<Receivable>((from, to) => {
      let query = supabase
        .from("receivables")
        .select("*, customers(name, customer_code)")
        .eq("organization_id", scope.organizationId)
        .eq("status", "open")
      if (scope.branchId) query = query.or(`branch_id.is.null,branch_id.eq.${scope.branchId}`)
      return query.order("id", { ascending: true }).range(from, to)
    })
  )
}

/** Contas a pagar com vencimento no período (empresa toda: não têm filial). */
export function listReportPayables(scope: ReportScope) {
  return listInRange<Payable>("payables", "*, suppliers(name)", "due_date", scope, { dateOnly: true, noBranch: true })
}

export function listReportFinanceEntries(scope: ReportScope) {
  return listInRange<FinanceEntry>("finance_entries", "*", "entry_date", scope, { dateOnly: true, noBranch: true })
}

export function listReportStockMovements(scope: ReportScope) {
  return listInRange<StockMovement>(
    "stock_movements",
    "*, products(name, unit), warehouses(name)",
    "created_at",
    scope,
    { noBranch: true }
  )
}

/** Lotes com saldo, para o relatório de validade. */
export function listReportStockLots(scope: Pick<ReportScope, "organizationId">) {
  return optional(() =>
    fetchAllPages<StockLot>((from, to) =>
      supabase
        .from("stock_lots")
        .select("*, products(name, unit), warehouses(name)")
        .eq("organization_id", scope.organizationId)
        .gt("quantity", 0)
        .order("id", { ascending: true })
        .range(from, to)
    )
  )
}

export function listReportPurchaseOrders(scope: ReportScope) {
  return listInRange<PurchaseOrder>(
    "purchase_orders",
    "*, suppliers(name), purchase_order_items(*)",
    "created_at",
    scope,
    { noBranch: true }
  )
}

export function listReportSaleReturns(scope: ReportScope) {
  return listInRange<SaleReturn>(
    "sale_returns",
    "*, customers(name), sale_return_items(id, product_name, quantity, total_amount)",
    "created_at",
    scope
  )
}
