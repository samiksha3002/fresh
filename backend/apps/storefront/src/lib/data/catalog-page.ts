import "server-only"
import { cache } from "react"
import { notFound } from "next/navigation"
import { listProductsWithSort } from "./products"
import { getRegion } from "./regions"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"

export function catalogPageNumber(value?: string) {
  if (value === undefined) return 1
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) notFound()
  return Number(value)
}

// Request-only memoization shares the listing between metadata and page render.
// Resolve before returning a Suspense boundary so invalid pages get HTTP 404.
export const getCatalogPage = cache(async (
  countryCode: string, pageValue?: string, sortBy: SortOptions = "created_at", categoryId?: string
) => {
  const page = catalogPageNumber(pageValue)
  const [region, result] = await Promise.all([
    getRegion(countryCode),
    listProductsWithSort({
      countryCode, page, sortBy,
      queryParams: {
        limit: 12,
        fields: "id,title,handle,thumbnail,created_at,metadata,*images,*variants.calculated_price",
        ...(categoryId ? { category_id: [categoryId] } : {}),
      },
    }),
  ])
  if (!region) notFound()
  const { products, count } = result.response
  const totalPages = Math.max(1, Math.ceil(count / 12))
  if (page > totalPages) notFound()
  return { region, products, count, totalPages, page }
})

export type CatalogPage = Awaited<ReturnType<typeof getCatalogPage>>
