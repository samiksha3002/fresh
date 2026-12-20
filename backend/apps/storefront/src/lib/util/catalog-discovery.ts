import type { HttpTypes } from "@medusajs/types"

export const brandKey = (value: string) =>
  value.trim().toLocaleLowerCase("en-US")

export function verifiedBrand(
  product: Pick<HttpTypes.StoreProduct, "metadata">
) {
  const brand = product.metadata?.brand
  return product.metadata?.brand_verified === true && typeof brand === "string"
    ? brand.trim()
    : ""
}

// A curated edit, not a database category or a partnership claim.
// Brand origins: cosrx.com/pages/about-us-old and somebymi.com/shopinfo/company.html.
export function inKBeautyEdit(
  product: Pick<HttpTypes.StoreProduct, "metadata">
) {
  return ["cosrx", "some by mi"].includes(brandKey(verifiedBrand(product)))
}

export function catalogBrands(products: HttpTypes.StoreProduct[]) {
  const brands = new Map<string, string>()
  for (const product of products) {
    const brand = verifiedBrand(product)
    if (brand && !brands.has(brandKey(brand)))
      brands.set(brandKey(brand), brand)
  }
  return Array.from(brands.values()).sort((a, b) => a.localeCompare(b))
}

export type ShowcaseVariant = {
  id: string
  title?: string | null
  manage_inventory?: boolean | null
  allow_backorder?: boolean | null
  inventory_quantity?: number | null
  options?: { value: string }[] | null
  calculated_price?: {
    calculated_amount?: number | null
    currency_code?: string | null
  } | null
}

export type ShowcaseProduct = {
  id: string
  title: string
  handle?: string | null
  description?: string | null
  thumbnail?: string | null
  images?: { url: string }[] | null
  variants?: ShowcaseVariant[] | null
}

export function variantAvailable(variant: ShowcaseVariant) {
  return (
    typeof variant.calculated_price?.calculated_amount === "number" &&
    (!variant.manage_inventory ||
      variant.allow_backorder ||
      (variant.inventory_quantity ?? 0) > 0)
  )
}

export function productImages(
  product: Pick<ShowcaseProduct, "thumbnail" | "images">
) {
  return Array.from(
    new Set(
      [
        product.thumbnail,
        ...(product.images || []).map((image) => image.url),
      ].filter((url): url is string => !!url)
    )
  )
}

export function showcaseProduct(
  product: HttpTypes.StoreProduct
): ShowcaseProduct {
  return {
    id: product.id,
    title: product.title,
    handle: product.handle,
    description: conciseDescription(product.description),
    thumbnail: product.thumbnail,
    images: product.images?.map(({ url }) => ({ url })),
    variants: product.variants?.map((variant) => ({
      id: variant.id,
      title: variant.title,
      manage_inventory: variant.manage_inventory,
      allow_backorder: variant.allow_backorder,
      inventory_quantity: variant.inventory_quantity,
      options: variant.options?.map(({ value }) => ({ value })),
      calculated_price: variant.calculated_price
        ? {
            calculated_amount: variant.calculated_price.calculated_amount,
            currency_code: variant.calculated_price.currency_code,
          }
        : null,
    })),
  }
}

export function conciseDescription(description?: string | null) {
  const text = (description || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > 140
    ? `${text.slice(0, 137).replace(/\s+\S*$/, "")}…`
    : text
}
