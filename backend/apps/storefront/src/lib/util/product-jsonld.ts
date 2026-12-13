import { HttpTypes } from "@medusajs/types"

const currencies: Record<string, string> = { us: "USD", gb: "GBP", au: "AUD" }

function imageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false
  try { return ["https:", "http:"].includes(new URL(value).protocol) } catch { return false }
}

// Medusa calculated_amount is already in major currency units. Never fall back
// to another market's price or invent identifiers, ratings or manufacturer data.
export function productJsonLd(product: HttpTypes.StoreProduct, country: string, canonical: string) {
  const currency = currencies[country]
  if (!currency || product.status !== "published") return null
  const offers = (product.variants || []).flatMap(variant => {
    const price = variant.calculated_price
    if (!price || price.currency_code?.toUpperCase() !== currency ||
      typeof price.calculated_amount !== "number" || !Number.isFinite(price.calculated_amount) || price.calculated_amount < 0) return []
    const availability = variant.manage_inventory === false ? "InStock"
      : typeof variant.inventory_quantity === "number" && variant.inventory_quantity > 0 ? "InStock"
      : variant.allow_backorder === true ? "BackOrder"
      : variant.manage_inventory === true && typeof variant.inventory_quantity === "number" ? "OutOfStock" : undefined
    return [{
      "@type": "Offer", url: canonical, price: price.calculated_amount,
      priceCurrency: currency,
      ...(variant.sku?.trim() ? { sku: variant.sku.trim() } : {}),
      ...(availability ? { availability: `https://schema.org/${availability}` } : {}),
    }]
  })
  if (!offers.length) return null
  const images = Array.from(new Set([...(product.images || []).map(image => image.url), product.thumbnail].filter(imageUrl)))
  // Only an explicitly verified metadata brand is eligible. Titles/tags and
  // the shop name are not evidence of a product's manufacturer.
  const brand = product.metadata?.brand_verified === true && typeof product.metadata?.brand === "string"
    ? product.metadata.brand.trim() : undefined
  const manufacturer = product.metadata?.manufacturer_verified === true && typeof product.metadata?.manufacturer === "string"
    ? product.metadata.manufacturer.trim() : undefined
  const mpn = product.metadata?.mpn_verified === true && typeof product.metadata?.mpn === "string"
    ? product.metadata.mpn.trim() : undefined
  return {
    "@context": "https://schema.org", "@type": "Product", "@id": `${canonical}#product`,
    name: product.title, url: canonical,
    ...(images.length ? { image: images } : {}),
    ...(product.variants?.length === 1 && offers[0].sku ? { sku: offers[0].sku } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(manufacturer ? { manufacturer: { "@type": "Organization", name: manufacturer } } : {}),
    ...(mpn ? { mpn } : {}),
    offers,
  }
}

export function serializeProductJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
}
