import { displayBrand } from "./display-brand"
import { asksForSunscreen, sunscreenName } from "./sun-care"

type Searchable = {
  title: string
  metadata?: Record<string, unknown> | null
  categories?: { name?: string }[] | null
}

const words = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 ? word.replace(/s$/, "") : word))

/** How well a product answers a search: its name counts most, its text least. */
function score(product: Searchable, term: string) {
  const wanted = words(term)
  const title = words(product.title)
  if (!wanted.length) return 0
  if (` ${title.join(" ")} `.includes(` ${wanted.join(" ")} `)) return 4
  if (asksForSunscreen(term) && sunscreenName.test(product.title)) return 4
  const named = [...title, ...words(displayBrand(product) || "")]
  const has = (list: string[]) => (word: string) => list.some((entry) => entry.startsWith(word))
  if (wanted.every(has(named))) return 3
  const filed = [...named, ...(product.categories || []).flatMap(({ name }) => words(name || ""))]
  if (wanted.every(has(filed))) return 2
  return wanted.some(has(named)) ? 1 : 0
}

/** Best matches first. Equal matches keep the order they came in. */
export function rankProducts<T extends Searchable>(products: T[], term: string): T[] {
  return products
    .map((product) => ({ product, points: score(product, term) }))
    .sort((a, b) => b.points - a.points)
    .map(({ product }) => product)
}
