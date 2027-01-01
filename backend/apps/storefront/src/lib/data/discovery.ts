import "server-only"
import { createHash } from "node:crypto"
import { cache } from "react"
import { sdk } from "@lib/config"
import { GUEST_CACHE_TAG } from "@lib/util/guest-render"
import { listProducts } from "./products"
import type { HttpTypes } from "@medusajs/types"

type Page = { products: HttpTypes.StoreProduct[]; more: boolean }

async function everyPage(read: (page: number) => Promise<Page>) {
  const products = new Map<string, HttpTypes.StoreProduct>()
  for (let page = 1; ; page++) {
    const result = await read(page)
    for (const product of result.products) {
      if (products.has(product.id))
        throw new Error("Discovery pagination repeated a product")
      products.set(product.id, product)
    }
    if (!result.more) return products
    if (!result.products.length)
      throw new Error("Discovery pagination stalled")
  }
}

// Texts, photos and categories: large, but the same in every country and for
// every visitor. The version is part of the cache key, so an edited, new or
// removed product is read again at once; five minutes covers any change that
// does not touch the product itself.
const DETAILS_PER_PAGE = 100
const readDetails = (version: string) =>
  everyPage(async (page) => {
    const offset = (page - 1) * DETAILS_PER_PAGE
    const { products, count } =
      await sdk.client.fetch<HttpTypes.StoreProductListResponse>(
        "/store/products",
        {
          method: "GET",
          query: {
            limit: DETAILS_PER_PAGE,
            offset,
            order: "-created_at",
            fields:
              "id,title,handle,status,description,thumbnail,created_at,metadata,*images,*categories,*options,variants.id,*variants.options",
          },
          headers: { "x-catalog-version": version },
          next: { revalidate: 300, tags: [GUEST_CACHE_TAG] },
          cache: "force-cache",
        }
      )
    if (!Array.isArray(products) || typeof count !== "number")
      throw new Error("Invalid Store API product response")
    return { products, more: count > offset + DETAILS_PER_PAGE }
  })

// Server-only, request-deduplicated catalog. The Store API enforces publication
// and sales-channel access; prices and availability are calculated per region.
export const getDiscoveryCatalog = cache(async (countryCode: string) => {
  // Which products are on sale, their prices and stock: as old as the page
  // may be, so a minute, or an hour on shared pages.
  const current = await everyPage(async (pageParam) => {
    const { response, nextPage } = await listProducts({
      countryCode,
      pageParam,
      queryParams: {
        limit: 200,
        order: "-created_at",
        fields:
          "id,status,updated_at,*variants.calculated_price,+variants.inventory_quantity,+variants.manage_inventory,+variants.allow_backorder",
      },
    })
    return { products: response.products, more: nextPage !== null }
  })
  if (!current.size) return []

  const version = createHash("sha256")
    .update(
      Array.from(current.values())
        .map(({ id, updated_at }) => `${id} ${updated_at}`)
        .join()
    )
    .digest("hex")
  const details = await readDetails(version)

  return Array.from(current.values()).flatMap((product) => {
    const detail = details.get(product.id)
    if (
      product.status !== "published" ||
      detail?.status !== "published" ||
      !detail.handle
    )
      return []
    const options = new Map(
      (detail.variants || []).map((variant) => [variant.id, variant.options])
    )
    return [
      {
        ...detail,
        variants: (product.variants || []).map((variant) => ({
          ...variant,
          options: options.get(variant.id) ?? null,
        })),
      },
    ]
  })
})
