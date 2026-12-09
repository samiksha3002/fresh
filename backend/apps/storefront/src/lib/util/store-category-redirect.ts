import { CanonicalSearchParams } from "./canonical-url"
import { categoryPath } from "./category-path"

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "")

// Old navigation used query filters which the store never applied. Resolve only
// verified catalog categories; do not invent product-type/category relationships.
export function storeCategoryRedirect(
  country: string, search: CanonicalSearchParams, categories: { handle: string; name?: string }[]
) {
  const filters = [search.category, search.concern].filter(value => value !== undefined)
  if (filters.length !== 1 || typeof filters[0] !== "string") return null
  const value = filters[0]
  const aliases: Record<string, string> = { "acne-texture": "acne", "hair-care": "hair-loss/care" }
  const candidate = aliases[value] || value
  const category = categories.find(item => item.handle === candidate ||
    normalize(item.handle) === normalize(candidate) || (item.name && normalize(item.name) === normalize(candidate)))
  if (!category && value !== "all-skincare") return null
  const query = new URLSearchParams()
  for (const [key, raw] of Object.entries(search)) {
    if (key === "category" || key === "concern" || raw === undefined) continue
    for (const entry of Array.isArray(raw) ? raw : [raw]) query.append(key, entry)
  }
  const route = category ? categoryPath(category.handle) : "/store"
  return `/${country}${route}${query.size ? `?${query.toString()}` : ""}`
}
