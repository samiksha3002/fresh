import "server-only"

import { unstable_rethrow } from "next/navigation"
import { listProducts } from "@lib/data/products"
import { HttpTypes } from "@medusajs/types"

const INITIAL_COUNT = 4

// One read for the first visible row, so crawlers get product links without
// JavaScript. The client loader continues from here and skips repeats.
export async function getInitialRelatedProducts(
  product: HttpTypes.StoreProduct, countryCode: string
): Promise<HttpTypes.StoreProduct[]> {
  const categories = (product.categories || []).map(category => category.id)
  try {
    const { response } = await listProducts({
      countryCode,
      queryParams: {
        limit: 100, order: "id", is_giftcard: false,
        fields: "id,title,handle,thumbnail,metadata,*images,*variants.calculated_price",
        ...(categories.length ? { category_id: categories } : {}),
      },
    })
    // Start after the current product so links spread across the category
    // instead of every page linking to the same first four.
    const rows = response.products
    const at = rows.findIndex(row => row.id === product.id)
    return [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))]
      .filter(row => row.handle && row.variants?.some(variant => variant.calculated_price?.calculated_amount != null))
      .slice(0, INITIAL_COUNT)
  } catch (error) {
    unstable_rethrow(error)
    // Optional content: the client loader still runs when this read fails.
    return []
  }
}
