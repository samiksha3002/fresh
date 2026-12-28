import "server-only"
import { cache } from "react"
import { sdk } from "@lib/config"
import { regionalLocales, validHandle } from "@lib/util/regional-alternates"
import { listRegions } from "./regions"

type Product = { handle: string; status: string; categories?: { handle: string }[] | null }
type Category = { handle: string; name?: string; is_active: boolean; is_internal: boolean }

// Request-scoped memoization only: publication changes must not linger in SEO output.
export const getRegionalMarkets = cache(async () => {
  const regions = await listRegions()
  if (!Array.isArray(regions)) throw new Error("Invalid regional response")
  const markets = new Map<string, string>()
  for (const region of regions) for (const { iso_2 } of region.countries || []) {
    const country = iso_2?.toLowerCase()
    if (!country || !regionalLocales[country]) continue
    if (!region.id || (markets.has(country) && markets.get(country) !== region.id)) throw new Error("Ambiguous regional configuration")
    markets.set(country, region.id)
  }
  return markets
})
export const getRegionalCountries = cache(async () => Array.from((await getRegionalMarkets()).keys()))

async function* pages<T>(endpoint: string, key: string, query: Record<string, unknown>) {
  const seen = new Set<string>()
  for (let offset = 0; ;) {
    const result = await sdk.client.fetch<Record<string, unknown>>(endpoint, {
      query: { ...query, limit: 100, offset }, cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    const rows = result[key] as T[]
    const count = result.count
    if (!Array.isArray(rows) || !Number.isSafeInteger(count) || (count as number) < 0) throw new Error("Invalid catalog response")
    for (const row of rows) {
      const identity = JSON.stringify(row)
      if (seen.has(identity)) throw new Error("Catalog pagination repeated a row")
      seen.add(identity)
      yield row
    }
    offset += rows.length
    if (offset >= (count as number)) break
    if (!rows.length) throw new Error("Catalog pagination stalled")
  }
}
export const listIndexableCategories = cache(async () => {
  const categories: Category[] = []
  for await (const category of pages<Category>("/store/product-categories", "product_categories", { fields: "handle,name,is_active,is_internal" })) {
    if (category.is_active === true && category.is_internal === false && validHandle(category.handle, true)) categories.push(category)
  }
  return categories
})
export async function listIndexableProducts(regionId?: string, handle?: string) {
  const products: Product[] = []
  for await (const product of pages<Product>("/store/products", "products", { ...(regionId ? { region_id: regionId } : {}), fields: "handle,status,categories.handle", ...(handle ? { handle } : {}) })) {
    if (product.status === "published" && validHandle(product.handle) && (!handle || product.handle === handle)) products.push(product)
  }
  return products
}
export const getProductCountries = cache(async (handle: string): Promise<string[]> => {
  if (!validHandle(handle)) return []
  const markets = await getRegionalMarkets()
  // The Store API's region only selects prices; publication is the same in every
  // region, so one read answers for all of them. Whether a product can be bought
  // in a country is decided by its price there.
  return (await listIndexableProducts(undefined, handle)).length ? Array.from(markets.keys()) : []
})
// Only a complete product read proves that a category is empty. A product whose
// memberships are missing from the response makes the answer unknown, not zero.
export function hasCategoryProducts(products: Product[], handle: string) {
  return products.some(product => !Array.isArray(product.categories) ||
    product.categories.some(category => category.handle === handle))
}
export const getCategoryCountries = cache(async (handle: string): Promise<string[]> => {
  const categories = await listIndexableCategories()
  return categories.some(category => category.handle === handle) ? getRegionalCountries() : []
})
