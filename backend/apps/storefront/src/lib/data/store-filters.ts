import "server-only"
import { cache } from "react"
import { notFound } from "next/navigation"
import { catalogPageNumber, getCatalogPage } from "./catalog-page"
import { listProducts } from "./products"
import { getRegion } from "./regions"
import { listIndexableCategories } from "./regional-indexing"
import { needsStoreFiltering, storeFilter } from "@lib/util/store-filters"
import { sortProducts } from "@lib/util/sort-products"
import type { SortOptions } from "@modules/store/components/refinement-list/sort-products"
import type { HttpTypes } from "@medusajs/types"

export const getStoreCatalogPage = cache(async (
  country: string, pageValue?: string, sortBy: SortOptions = "created_at",
  category?: string | string[], concern?: string | string[]
) => {
  if (!needsStoreFiltering(category, concern)) return getCatalogPage(country, pageValue, sortBy)
  const page = catalogPageNumber(pageValue)
  const [region, categories] = await Promise.all([getRegion(country), listIndexableCategories()])
  if (!region) notFound()
  const filters = [storeFilter(category, categories), storeFilter(concern, categories)]
  const products: HttpTypes.StoreProduct[] = []
  const seen = new Set<string>()
  let batch = 1
  let next: number | null = 1
  while (next !== null) {
    const result = await listProducts({
      countryCode: country, pageParam: batch++,
      queryParams: {
        limit: 100, order: "-created_at",
        fields: "id,title,handle,thumbnail,created_at,metadata,*images,*variants.calculated_price,*categories",
      },
    })
    for (const product of result.response.products) {
      if (seen.has(product.id)) throw new Error("Product pagination repeated a row")
      seen.add(product.id)
      if (filters.every(filter => filter.matches(product))) products.push(product)
    }
    next = result.nextPage
    if (next !== null && !result.response.products.length) throw new Error("Product pagination stalled")
  }
  // Filter the entire regional catalog before sorting, counting or slicing.
  const count = products.length
  const totalPages = Math.max(1, Math.ceil(count / 12))
  if (page > totalPages) notFound()
  return {
    region, count, totalPages, page,
    products: sortProducts(products, sortBy).slice((page - 1) * 12, page * 12),
    label: filters.map(filter => filter.label).filter(Boolean).join(" · ") || "All products",
  }
})
