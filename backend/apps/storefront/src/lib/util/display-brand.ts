// Shops that some imported products were sourced from. The import stored the
// shop as the brand, so the real brand is read from the product's own title.
const sourceShops = ["asiabeautymall", "seoulia", "easyoptionxy", "korean otc", "paris pharmacy", "haven co. beauty"]

const titleBrands: [RegExp, string][] = [
  [/\babib\b/i, "Abib"],
  [/\bacwell\b/i, "acwell"],
  [/\baestura\b/i, "AESTURA"],
  [/\baxis-y\b/i, "AXIS-Y"],
  [/\bbeauty of joseon\b/i, "Beauty of Joseon"],
  [/\bbiodance\b/i, "Biodance"],
  [/\bbioderma\b/i, "Bioderma"],
  [/\bclarins\b/i, "Clarins"],
  [/\bdr\. melaxin\b/i, "Dr. Melaxin"],
  [/\bembryolisse\b/i, "Embryolisse"],
  [/\beqqualberry\b/i, "EQQUALBERRY"],
  [/\bhada labo\b/i, "Hada Labo"],
  [/\billiyoon\b/i, "ILLIYOON"],
  [/\blaneige\b/i, "Laneige"],
  [/\bneogen\b/i, "NEOGEN"],
  [/\bnumbuzin\b/i, "numbuzin"],
  [/\bobagi\b/i, "Obagi"],
  [/\bpurito\b/i, "PURITO SEOUL"],
  [/\bround lab\b/i, "Round Lab"],
]

/** The brand to print on a product card, or nothing when it is not known. */
export function displayBrand(product: { title?: string | null; metadata?: Record<string, unknown> | null }) {
  const stored = product.metadata?.brand
  if (typeof stored !== "string" || !stored.trim()) return null
  if (!sourceShops.includes(stored.trim().toLowerCase())) return stored.trim()
  return titleBrands.find(([name]) => name.test(product.title || ""))?.[1] ?? null
}
