import "server-only"
import { cache } from "react"
import { listProducts } from "./products"
import type { HttpTypes } from "@medusajs/types"

// Server-only, request-deduplicated catalog. The Store API enforces publication
// and sales-channel access; prices and availability are calculated per region.
export const getDiscoveryCatalog = cache(async (countryCode: string) => {
  const products = new Map<string, HttpTypes.StoreProduct>()
  const seen = new Set<string>()
  let page = 1
  let next: number | null = 1
  while (next !== null) {
    const result = await listProducts({
      countryCode,
      pageParam: page++,
      queryParams: {
        limit: 100,
        order: "-created_at",
        fields:
          "id,title,handle,status,description,thumbnail,created_at,metadata,*images,*categories,*options,*variants.calculated_price,*variants.options,+variants.inventory_quantity,+variants.manage_inventory,+variants.allow_backorder",
      },
    })
    for (const product of result.response.products) {
      if (seen.has(product.id))
        throw new Error("Discovery pagination repeated a product")
      seen.add(product.id)
      if (product.status === "published" && product.handle)
        products.set(product.id, product)
    }
    next = result.nextPage
    if (next !== null && !result.response.products.length)
      throw new Error("Discovery pagination stalled")
  }
  return Array.from(products.values())
})
