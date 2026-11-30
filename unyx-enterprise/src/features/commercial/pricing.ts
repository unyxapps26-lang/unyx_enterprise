import type { ProductPrice } from "@/services/erpApi"

/**
 * Preço unitário do produto para a quantidade: na tabela escolhida vale a faixa com a
 * maior quantidade mínima atingida; sem tabela ou sem faixa, o preço do cadastro.
 */
export function priceFor(
  basePrice: number,
  prices: Pick<ProductPrice, "product_id" | "price_table_id" | "min_quantity" | "price">[],
  productId: string,
  priceTableId: string | null,
  quantity: number
) {
  if (!priceTableId) return Number(basePrice)
  const tiers = prices
    .filter((p) => p.product_id === productId && p.price_table_id === priceTableId && Number(p.min_quantity) <= quantity)
    .sort((a, b) => Number(b.min_quantity) - Number(a.min_quantity))
  return tiers.length ? Number(tiers[0].price) : Number(basePrice)
}
