import { sunscreenName } from "./sun-care"

type Category = { handle: string; name?: string }
type Product = { title: string; categories?: Category[] | null }

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "")
const aliases: Record<string, string> = {
  acnetexture: "acne",
  haircare: "hairlosscare",
  sensitiveskin: "sensitiveskinbarrierrepairdryskin",
}

// Match catalog membership or explicit product labels, never inferred ingredient
// benefits. A group is OR; separate category/concern selections are AND.
export function storeFilter(selection: string | string[] | undefined, categories: Category[]) {
  if (selection === undefined) return { label: "", matches: (_product: Product) => true }
  if (typeof selection !== "string") return { label: "Products", matches: (_product: Product) => false }
  const key = normalize(selection)
  if (["all", "allproducts", "allskincare"].includes(key)) return { label: "", matches: (_product: Product) => true }
  const handles = categories.filter(category =>
    [normalize(category.handle), normalize(category.name || "")].includes(aliases[key] || key)
  ).map(category => category.handle)
  let label = categories.find(category => handles.includes(category.handle))?.name || selection
  let titlePattern: RegExp | undefined
  if (key === "sunscreens") {
    label = "Sunscreens"
    titlePattern = sunscreenName
  } else if (key === "darkspots") {
    label = "Dark spots"
    handles.push(...categories.filter(category => ["mild---moderate-pigmentation", "stubborn-pigmentation"].includes(category.handle)).map(category => category.handle))
    titlePattern = /\bdark[\s-]+spots?\b/i
  } else if (key === "sensitiveskin") {
    label = "Sensitive skin"
    titlePattern = /\bsensitive[\s-]+skin\b/i
  }
  return {
    label,
    matches: (product: Product) => !!titlePattern?.test(product.title) ||
      !!product.categories?.some(category => handles.includes(category.handle)),
  }
}

export function needsStoreFiltering(category: unknown, concern: unknown) {
  return category === "sunscreens" || concern === "dark-spots" || concern === "sensitive-skin" ||
    (category !== undefined && concern !== undefined)
}
