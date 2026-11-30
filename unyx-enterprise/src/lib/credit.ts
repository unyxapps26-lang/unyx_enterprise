/** Saldo de crédito do cliente (função customer_credit do banco). */
export interface CreditSnapshot {
  credit_limit: number
  open_amount: number
  overdue_amount: number
}

function brl(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

/**
 * Mesmas regras de create_receivables no banco, para avisar antes de fechar a venda
 * a prazo. Devolve a mensagem do problema ou null quando o crédito cobre o valor.
 */
export function creditProblem(credit: CreditSnapshot | null, amount: number) {
  if (!credit) return "Cliente não encontrado para venda a prazo."
  if (credit.credit_limit <= 0) return "Este cliente não tem limite de crédito. Defina o limite no cadastro de Clientes."
  if (credit.overdue_amount > 0) return `Cliente inadimplente: há ${brl(credit.overdue_amount)} vencidos.`
  const available = credit.credit_limit - credit.open_amount
  if (amount > available + 0.005) return `Limite insuficiente: disponível ${brl(Math.max(0, available))}.`
  return null
}
