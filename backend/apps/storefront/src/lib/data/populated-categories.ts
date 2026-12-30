import "server-only"
import { cache } from "react"
import { sdk } from "@lib/config"
import { GUEST_CACHE_TAG } from "@lib/util/guest-render"
import { getRegion } from "./regions"

const LIMIT = 200

type Row = { id: string; categories?: { handle: string }[] | null }

/**
 * Handles of the categories that have products in this country, or null when
 * that cannot be told. Every page needs this for its menu, so it is a small
 * read that is kept for ten minutes and shared by all visitors.
 */
export const listPopulatedCategories = cache(async (countryCode: string): Promise<string[] | null> => {
  try {
    const region = await getRegion(countryCode)
    if (!region) return null
    const handles = new Set<string>()
    for (let offset = 0; ; offset += LIMIT) {
      const { products, count } = await sdk.client.fetch<{ products: Row[]; count: number }>("/store/products", {
        method: "GET",
        query: { limit: LIMIT, offset, region_id: region.id, order: "-created_at", fields: "id,categories.handle" },
        next: { revalidate: 600, tags: [GUEST_CACHE_TAG] },
        cache: "force-cache",
      })
      if (!Array.isArray(products) || typeof count !== "number") return null
      for (const { categories } of products) {
        if (!Array.isArray(categories)) return null
        for (const { handle } of categories) handles.add(handle)
      }
      if (offset + LIMIT >= count) break
      if (!products.length) return null
    }
    return handles.size ? Array.from(handles) : null
  } catch (error) {
    // Next.js uses errors with a digest for its own control flow.
    if ((error as { digest?: string })?.digest) throw error
    return null
  }
})
