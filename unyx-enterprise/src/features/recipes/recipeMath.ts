// Contas da ficha técnica, as mesmas do banco (recipe_portion_costs / consume_recipe_on_sale).

export interface CostLine {
  quantity: number
  waste_pct: number
  unit_cost: number | null
}

/** Quantidade bruta: o que sai do estoque contando a perda no preparo. */
export function grossQuantity(quantity: number, wastePct: number) {
  return quantity * (1 + wastePct / 100)
}

export function lineCost(line: CostLine) {
  return grossQuantity(line.quantity, line.waste_pct) * (line.unit_cost ?? 0)
}

/** Custo da receita inteira e da porção; conta quantos ingredientes estão sem custo cadastrado. */
export function recipeCost(lines: CostLine[], yieldPortions: number) {
  const total = lines.reduce((sum, line) => sum + lineCost(line), 0)
  const missingCosts = lines.filter((line) => !line.unit_cost || line.unit_cost <= 0).length
  const portion = yieldPortions > 0 ? total / yieldPortions : 0
  return { total, portion, missingCosts }
}

/** Margem do prato a partir do preço de venda e do custo da porção. */
export function dishMargin(price: number, portionCost: number) {
  const margin = price - portionCost
  return {
    margin,
    marginPct: price > 0 ? (margin / price) * 100 : null,
    cmvPct: price > 0 ? (portionCost / price) * 100 : null,
  }
}

/** Faixa do CMV do prato: até 30% saudável, até 40% atenção, acima disso alto. */
export function cmvTone(cmvPct: number | null): "success" | "warning" | "danger" | "" {
  if (cmvPct == null) return ""
  if (cmvPct <= 30) return "success"
  if (cmvPct <= 40) return "warning"
  return "danger"
}

/** Diferença do consumo real sobre o previsto, em %. Sem previsto não há comparação. */
export function consumptionGapPct(planned: number, actual: number) {
  if (planned <= 0) return null
  return ((actual - planned) / planned) * 100
}
