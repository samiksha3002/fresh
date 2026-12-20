"use server"

import { listProducts } from "@lib/data/products"
import { getRegion } from "@lib/data/regions"
import ProductPreview from "../product-preview"

export type RelatedCursor = { phase: "category" | "catalog"; page: number }

export async function loadRelatedProducts(productId: string, countryCode: string, cursor: RelatedCursor = { phase: "category", page: 1 }) {
  if (!/^prod_[\w]+$/.test(productId) || !/^[a-z]{2}$/.test(countryCode) || !Number.isSafeInteger(cursor.page) || cursor.page < 1 || cursor.page > 10000 || !["category", "catalog"].includes(cursor.phase)) throw new Error("Invalid related product request")
  const [region, current] = await Promise.all([
    getRegion(countryCode),
    listProducts({ countryCode, queryParams: { id: [productId], fields: "id,*categories", limit: 1 } }),
  ])
  if (!region || !current.response.products[0]) return { items: [], cursor: null }
  const categories = (current.response.products[0].categories || []).map(category => category.id)
  const phase = categories.length ? cursor.phase : "catalog"
  const result = await listProducts({
    countryCode, pageParam: cursor.page,
    queryParams: {
      limit: 12, order: "id", is_giftcard: false,
      fields: "id,title,handle,thumbnail,*images,+metadata,*categories,*variants.calculated_price,+variants.inventory_quantity",
      ...(phase === "category" ? { category_id: categories } : {}),
    },
  })
  const products = result.response.products.filter(product =>
    product.id !== productId && product.handle &&
    (phase === "category" || !(product.categories || []).some(category => categories.includes(category.id))) &&
    product.variants?.some(variant => variant.calculated_price?.calculated_amount != null)
  )
  const next: RelatedCursor | null = result.nextPage
    ? { phase, page: result.nextPage }
    : phase === "category" ? { phase: "catalog", page: 1 } : null
  return {
    items: await Promise.all(products.map(async product => ({ id: product.id, card: await ProductPreview({ product, region }) }))),
    cursor: next,
  }
}
