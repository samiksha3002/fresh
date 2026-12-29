import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { isRestrictedProduct, matchingCountry, productAllowedInCountry, rsImportedIds } from "../lib/rs-market-policy"

const unavailable = () => { throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "One or more items cannot be sold or shipped to this country.") }
const queryFor = (container: MedusaContainer) => container.resolve(ContainerRegistrationKeys.QUERY)

async function regionCountries(container: MedusaContainer, regionId?: unknown) {
  if (typeof regionId !== "string") return []
  const { data } = await queryFor(container).graph({ entity: "region", filters: { id: regionId }, fields: ["id", "countries.iso_2"] })
  return (data[0]?.countries || []).map((c: any) => c.iso_2)
}

export async function countryProductExclusions(container: MedusaContainer, context: Record<string, any>) {
  let cart: any
  if (typeof context.cart_id === "string") {
    const { data } = await queryFor(container).graph({ entity: "cart", filters: { id: context.cart_id }, fields: ["id", "region_id", "shipping_address.country_code"] })
    cart = data[0]
    if (!cart || (context.region_id && context.region_id !== cart.region_id)) return [...rsImportedIds]
  }
  const countries = await regionCountries(container, context.region_id || cart?.region_id)
  const country = matchingCountry(countries, [context.country_code, cart?.shipping_address?.country_code])
  if (!country) return [...rsImportedIds]
  const { data } = await queryFor(container).graph({ entity: "product", filters: { id: [...rsImportedIds] }, fields: ["id", "metadata"], pagination: { take: rsImportedIds.size } })
  const allowed = new Set(data.filter(p => productAllowedInCountry(p as any, country)).map(p => p.id))
  return [...rsImportedIds].filter(id => !allowed.has(id))
}

// Called before cart mutation and again inside the final completion hook. The
// authoritative products are re-read; client-supplied item metadata is ignored.
export async function assertCartMarket(container: MedusaContainer, cartId?: string, input: Record<string, any> = {}) {
  let cart: any
  if (cartId) {
    const { data } = await queryFor(container).graph({ entity: "cart", filters: { id: cartId }, fields: ["id", "region_id", "shipping_address.country_code", "items.product_id"] })
    cart = data[0]
    if (!cart) return // Existing route validation retains its normal not-found response.
  }
  const productIds = new Set<string>((cart?.items || []).map((i: any) => i.product_id).filter(Boolean))
  const variantIds = [input.variant_id, ...(Array.isArray(input.items) ? input.items.map(i => i?.variant_id) : [])].filter(v => typeof v === "string")
  if (variantIds.length) {
    const { data } = await queryFor(container).graph({ entity: "variant", filters: { id: variantIds }, fields: ["id", "product_id"] })
    for (const variant of data) if (variant.product_id) productIds.add(variant.product_id)
  }
  const restricted = [...productIds].filter(id => isRestrictedProduct({ id }))
  if (!restricted.length) return
  const countries = await regionCountries(container, input.region_id || cart?.region_id)
  const addressCountry = input.shipping_address && Object.prototype.hasOwnProperty.call(input.shipping_address, "country_code")
    ? input.shipping_address.country_code : cart?.shipping_address?.country_code
  const country = matchingCountry(countries, [addressCountry, input.country_code])
  const { data } = await queryFor(container).graph({ entity: "product", filters: { id: restricted }, fields: ["id", "metadata"] })
  if (data.length !== restricted.length || data.some(p => !productAllowedInCountry(p as any, country))) unavailable()
}
