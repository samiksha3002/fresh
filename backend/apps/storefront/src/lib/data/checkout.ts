"use server"

import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"
import { revalidateTag } from "next/cache"
import { getAuthHeaders, getCartId, getCacheTag } from "./cookies"
import { getRegion } from "./regions"
import { addressError, CHECKOUT_COUNTRIES, CheckoutAddress, isCheckoutCountry } from "@lib/util/checkout"
import { getStates, normalizeProvince } from "@lib/util/country-states"

export async function retrieveCheckoutCart() {
  const id = await getCartId()
  if (!id) return null
  const { cart } = await sdk.client.fetch<HttpTypes.StoreCartResponse>(`/store/carts/${id}`, {
    headers: await getAuthHeaders(), cache: "no-store",
    query: { fields: "*items,*items.variant,*items.product,*region,*shipping_address,*billing_address,*shipping_methods,*payment_collection.payment_sessions,*promotions" },
  })
  return cart
}

async function invalidateCheckout() {
  revalidateTag(await getCacheTag("carts"))
  revalidateTag(await getCacheTag("fulfillment"))
}

export async function synchronizeCheckoutCart(country: string) {
  if (!isCheckoutCountry(country)) throw new Error("This shipping country is not supported.")
  const region = await getRegion(country)
  if (!region || region.currency_code !== CHECKOUT_COUNTRIES[country].currency) throw new Error("Country and currency configuration do not match. Please contact Kovea Touch.")
  const cart = await retrieveCheckoutCart()
  if (!cart) return null
  if (cart.region_id !== region.id || (cart.shipping_address?.country_code && cart.shipping_address.country_code !== country)) {
    await sdk.store.cart.update(cart.id, {
      region_id: region.id,
      shipping_address: { country_code: country, province: "", postal_code: "", city: "", address_1: "", address_2: "" },
    }, {}, await getAuthHeaders())
    return retrieveCheckoutCart()
  }
  return cart
}

function validateAddress(address: CheckoutAddress) {
  const error = addressError(address)
  if (error) throw new Error(error)
  if (address.province && getStates(address.country_code) && !normalizeProvince(address.country_code, address.province)) throw new Error("Choose a valid state or region.")
}

export async function saveCheckoutDelivery(input: { email: string; shipping_address: CheckoutAddress; billing_address: CheckoutAddress }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) throw new Error("Enter a valid email address.")
  validateAddress(input.shipping_address)
  validateAddress(input.billing_address)
  const country = input.shipping_address.country_code
  const cart = await synchronizeCheckoutCart(country)
  if (!cart) throw new Error("Your cart is unavailable. Please return to your cart.")
  // Medusa recalculates prices, tax, shipping eligibility and payment collection.
  await sdk.store.cart.update(cart.id, input, {}, await getAuthHeaders())
  const { shipping_options } = await sdk.client.fetch<HttpTypes.StoreShippingOptionListResponse>("/store/shipping-options", {
    query: { cart_id: cart.id }, headers: await getAuthHeaders(), cache: "no-store",
  })
  await invalidateCheckout()
  return { shipping_options, cart: await retrieveCheckoutCart() }
}

export async function selectCheckoutShipping(optionId: string) {
  const cart = await retrieveCheckoutCart()
  if (!cart?.shipping_address) throw new Error("Save a valid delivery address first.")
  validateAddress(cart.shipping_address as CheckoutAddress)
  const country = cart.shipping_address.country_code!
  if (!isCheckoutCountry(country) || cart.currency_code !== CHECKOUT_COUNTRIES[country].currency) throw new Error("Please select your delivery country again.")
  const { shipping_options } = await sdk.client.fetch<HttpTypes.StoreShippingOptionListResponse>("/store/shipping-options", {
    query: { cart_id: cart.id }, headers: await getAuthHeaders(), cache: "no-store",
  })
  if (!shipping_options.some(option => option.id === optionId)) throw new Error("This shipping method is no longer available for your address.")
  await sdk.store.cart.addShippingMethod(cart.id, { option_id: optionId }, {}, await getAuthHeaders())
  await invalidateCheckout()
  return retrieveCheckoutCart()
}
