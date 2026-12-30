import "server-only"
import { HttpTypes } from "@medusajs/types"
import { rankProducts } from "@lib/util/search-rank"
import { asksForSunscreen } from "@lib/util/sun-care"
import { listProducts } from "./products"

const PER_PAGE = 12

// The Store API finds a word anywhere, also deep in a description, and cannot
// order by relevance. Read the short form of every match, order it here, then
// read the full cards of one page only.
export async function searchProducts(countryCode: string, term: string, page: number) {
  const findAll = async (q: string) => {
    const found: HttpTypes.StoreProduct[] = []
    for (let batch: number | null = 1; batch !== null; ) {
      const result = await listProducts({
        countryCode,
        pageParam: batch,
        queryParams: { q, limit: 200, order: "-created_at", fields: "id,title,metadata,categories.name" },
      })
      found.push(...result.response.products)
      batch = result.response.products.length ? result.nextPage : null
    }
    return found
  }
  const found = await Promise.all((asksForSunscreen(term) ? [term, "spf"] : [term]).map(findAll))
  const matches = new Map(found.flat().map((product) => [product.id, product]))
  const ranked = rankProducts(Array.from(matches.values()), term)
  const ids = ranked.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(({ id }) => id)
  const cards = ids.length
    ? (await listProducts({ countryCode, queryParams: { id: ids, limit: PER_PAGE } })).response.products
    : []
  return {
    count: ranked.length,
    totalPages: Math.max(1, Math.ceil(ranked.length / PER_PAGE)),
    products: ids.flatMap((id) => cards.find((card) => card.id === id) ?? []),
  }
}
