// O servidor devolve no máximo 1000 linhas por consulta (max_rows do Supabase).
// Relatórios precisam do período inteiro: busca página a página até acabar.
export const PAGE_SIZE = 1000

type PageResult = { data: unknown[] | null; error: { message: string; code?: string } | null }

export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult>
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw Object.assign(new Error(error.message), { code: error.code })
    const chunk = (data ?? []) as T[]
    rows.push(...chunk)
    if (chunk.length < PAGE_SIZE) return rows
  }
}
