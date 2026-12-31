"use server"

import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"
import { revalidateTag } from "next/cache"
import { getAuthHeaders, getCacheTag, getCartId } from "./cookies"
import { getRegion } from "./regions"

export type CartRegionResult =
  | { status: "ready"; cartId?: string }
  | {
      status: "unavailable" | "error" | "missing"
      message: string
      previousCountry?: string
    }

// Called from a client action, never during rendering or a prefetched GET.
// A failed lookup must not create a replacement cart or remove any items.
export async function synchronizeCartRegion(
  countryCode: string
): Promise<CartRegionResult> {
  const country = countryCode.toLowerCase()
  if (!["us", "gb", "au"].includes(country)) {
    return { status: "error", message: "Please select a supported country." }
  }

  const cartId = await getCartId()
  if (!cartId) return { status: "ready" }

  let previousCountry: string | undefined
  let readingCart = false
  try {
    const headers = await getAuthHeaders()
    const region = await getRegion(country)
    if (!region) throw new Error("Region unavailable")

    readingCart = true
    // Cart prices may have changed in another tab. Do not use the render cache.
    const { cart } = await sdk.client.fetch<HttpTypes.StoreCartResponse>(
      `/store/carts/${cartId}`,
      {
        method: "GET",
        query: {
          fields:
            "id,region_id,currency_code,sales_channel_id,*region.countries,*items",
        },
        headers,
        cache: "no-store",
      }
    )
    readingCart = false
    previousCountry = cart.region?.countries
      ?.find((entry) =>
        ["us", "gb", "au"].includes(entry.iso_2?.toLowerCase() || "")
      )
      ?.iso_2?.toLowerCase()

    if (
      cart.region_id !== region.id ||
      cart.currency_code !== region.currency_code
    ) {
      const productIds = Array.from(
        new Set(
          (cart.items || [])
            .map((item) => item.product_id)
            .filter((id): id is string => !!id)
        )
      )
      const variants = new Map<string, HttpTypes.StoreProductVariant>()
      for (let offset = 0; offset < productIds.length; offset += 100) {
        const { products } =
          await sdk.client.fetch<HttpTypes.StoreProductListResponse>(
            "/store/products",
            {
              method: "GET",
              query: {
                id: productIds.slice(offset, offset + 100),
                limit: 100,
                region_id: region.id,
                ...(cart.sales_channel_id
                  ? { sales_channel_id: cart.sales_channel_id }
                  : {}),
                fields: "id,*variants.calculated_price",
              },
              headers,
              cache: "no-store",
            }
          )
        for (const product of products) {
          for (const variant of product.variants || [])
            variants.set(variant.id, variant)
        }
      }

      const unavailable = cart.items?.some((item) => {
        const price = variants.get(item.variant_id || "")?.calculated_price
        return (
          (item as HttpTypes.StoreCartLineItem & { is_custom_price?: boolean })
            .is_custom_price ||
          !item.product_id ||
          !price ||
          price.currency_code !== region.currency_code ||
          typeof price.calculated_amount !== "number" ||
          !Number.isFinite(price.calculated_amount) ||
          price.calculated_amount < 0
        )
      })
      if (unavailable) {
        return {
          status: "unavailable",
          message:
            "Some cart items aren't available in this country. Return to your previous country to review your cart, or try again. No items have been removed.",
          previousCountry,
        }
      }

      // Medusa recalculates prices and totals. Never replace items or quantities.
      // The country goes along because the backend checks imported products
      // against the cart's address, which still names the previous country.
      await sdk.store.cart.update(
        cartId,
        { region_id: region.id, shipping_address: { country_code: country } },
        {},
        headers
      )
    }

    // Refresh both cart display and region-dependent delivery options, including
    // when a different tab has already updated the backend cart.
    for (const name of ["carts", "fulfillment"]) {
      const tag = await getCacheTag(name)
      if (tag) revalidateTag(tag)
    }
    return { status: "ready", cartId }
  } catch (error) {
    return {
      // Only a definite "not found" for this cart, never an outage.
      status:
        readingCart && (error as { status?: number })?.status === 404
          ? "missing"
          : "error",
      message:
        "We couldn't update your cart for this country. Please try again or return to your previous country to review your cart.",
      previousCountry,
    }
  }
}
