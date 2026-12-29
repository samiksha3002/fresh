import { randomUUID } from "node:crypto"
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import type { ILockingModule, MedusaContainer } from "@medusajs/framework/types"
import { updateCartWorkflow, refreshCartItemsWorkflow, listShippingOptionsForCartWorkflow, listShippingOptionsForCartWithPricingWorkflow, addShippingMethodToCartWorkflow, createPaymentCollectionForCartWorkflow, createPaymentSessionsWorkflow, completeCartWorkflow } from "@medusajs/medusa/core-flows"
import { CHECKOUT_MODULE } from "../modules/checkout"
import CheckoutModuleService from "../modules/checkout/service"
import { cartFingerprint, checkoutPolicy, PAY_LATER_PROVIDER, type CheckoutQuoteInput } from "../lib/checkout-policy"
import { assertCartMarket } from "./rs-market-eligibility"

const fail = (message: string) => { throw new MedusaError(MedusaError.Types.INVALID_DATA, message) }
export async function readCheckoutCart(container: MedusaContainer, id: string) {
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "cart", filters: { id },
    fields: ["*", "items.*", "items.variant.*", "items.product.*", "items.product.sales_channels.id", "region.countries.*", "shipping_address.*", "billing_address.*", "shipping_methods.*", "payment_collection.payment_sessions.*"],
  })
  if (!data[0]) fail("Cart unavailable")
  return data[0] as any
}
function validateMarket(cart: any, country: string) {
  const currencies = { us: "usd", gb: "gbp", au: "aud" }
  if (!currencies[country] || cart.currency_code !== currencies[country] ||
      !cart.region?.countries?.some((entry: any) => entry.iso_2 === country)) fail("Select the matching store region before checkout")
  if (!cart.items?.length || cart.items.some((item: any) => !item.variant_id || item.product?.status !== "published" || !item.product?.sales_channels?.some((channel: any) => channel.id === cart.sales_channel_id))) fail("A product is no longer available")
}
const getService = (container: MedusaContainer) => container.resolve<CheckoutModuleService>(CHECKOUT_MODULE)
async function sessionFor(container: MedusaContainer, cartId: string) {
  const service = getService(container)
  const [found] = await service.listCheckoutSessions({ cart_id: cartId })
  return found || await service.createCheckoutSessions({ cart_id: cartId, receipt_token: randomUUID() })
}
export async function readExistingOrder(container: MedusaContainer, cartId: string) {
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "order_cart", fields: ["order_id"], filters: { cart_id: cartId },
  })
  return data[0]?.order_id as string | undefined
}
export async function completePayLater(container: MedusaContainer, input: { cart_id: string; quote_id: string }) {
  const service = getService(container)
  const session = await sessionFor(container, input.cart_id)
  const existing = session.order_id || await readExistingOrder(container, input.cart_id)
  if (existing) {
    await service.updateCheckoutSessions({ id: session.id, order_id: existing, state: "completed" })
    return { receipt_token: session.receipt_token }
  }
  if (session.quote_id !== input.quote_id || !session.expires_at || new Date(session.expires_at).getTime() < Date.now()) fail("Delivery quote expired. Refresh delivery before placing your order")
  await refreshCartItemsWorkflow(container).run({ input: { cart_id: input.cart_id, force_refresh: true, force_tax_calculation: true } })
  const beforeShipping = await readCheckoutCart(container, input.cart_id)
  const optionId = beforeShipping.shipping_methods?.[0]?.shipping_option_id
  if (!optionId) fail("Select an available delivery method")
  await addShippingMethodToCartWorkflow(container).run({ input: { cart_id: input.cart_id, options: [{ id: optionId }] } })
  const cart = await readCheckoutCart(container, input.cart_id)
  validateMarket(cart, cart.shipping_address?.country_code)
  if (session.fingerprint !== cartFingerprint(cart)) fail("Your cart or total changed. Refresh delivery and review your total")
  if (!cart.shipping_methods?.length) fail("Select an available delivery method")
  const { result: options } = await listShippingOptionsForCartWorkflow(container).run({ input: { cart_id: cart.id } })
  if (!options.some((option: any) => option.id === cart.shipping_methods[0].shipping_option_id && !option.insufficient_inventory)) fail("Delivery is no longer available")
  const payment = container.resolve(Modules.PAYMENT)
  const providers = await payment.listPaymentProviders({ id: [PAY_LATER_PROVIDER], is_enabled: true })
  if (!providers.length) fail("Pay Later is unavailable")
  // Validation in Medusa also checks the provider's regional enablement.
  await service.updateCheckoutSessions({ id: session.id, state: "completing" })
  if (!cart.payment_collection?.id) await createPaymentCollectionForCartWorkflow(container).run({ input: { cart_id: cart.id } })
  const refreshed = await readCheckoutCart(container, cart.id)
  await createPaymentSessionsWorkflow(container).run({ input: { payment_collection_id: refreshed.payment_collection.id, provider_id: PAY_LATER_PROVIDER } })
  const { result } = await completeCartWorkflow(container).run({ input: { id: cart.id } })
  // A crash after completion is recovered through order_cart on the next call.
  await service.updateCheckoutSessions({ id: session.id, order_id: result.id, state: "completed" })
  return { receipt_token: session.receipt_token }
}
const checkoutStep = createStep("checkout", async (input: { cart_id: string; quote?: CheckoutQuoteInput; quote_id?: string }, { container }) => {
  if (checkoutPolicy().mode !== "pay_later") fail("Pay Later is not enabled")
  const result = await container.resolve<ILockingModule>(Modules.LOCKING).execute("pay-later:" + input.cart_id, async () => {
    if (!input.quote) return completePayLater(container, { cart_id: input.cart_id, quote_id: input.quote_id! })
    const service = getService(container)
    const session = await sessionFor(container, input.cart_id)
    if (session.order_id || await readExistingOrder(container, input.cart_id)) fail("This cart already has an order. Retry Place Order to view the receipt")
    const initial = await readCheckoutCart(container, input.cart_id)
    validateMarket(initial, input.quote.address.country_code)
    await assertCartMarket(container, initial.id, { country_code: input.quote.address.country_code })
    const { full_name, email, ...address } = input.quote.address
    const [first_name, ...rest] = full_name.split(/\s+/)
    const shippingAddress = { ...address, first_name, last_name: rest.join(" ") }
    await updateCartWorkflow(container).run({ input: {
      id: initial.id, customer_id: initial.customer_id || undefined, email, shipping_address: shippingAddress, billing_address: shippingAddress,
      metadata: { ...initial.metadata, checkout_payment_mode: "pay_later", payment_state: "awaiting_payment", customer_notes: input.quote.notes },
    } })
    await refreshCartItemsWorkflow(container).run({ input: { cart_id: initial.id, promo_codes: input.quote.promo_codes, force_refresh: true, force_tax_calculation: true } })
    const { result: available } = await listShippingOptionsForCartWorkflow(container).run({ input: { cart_id: initial.id } })
    const eligible = available.filter((option: any) => !option.insufficient_inventory && option.id)
    const { result: priced } = eligible.length ? await listShippingOptionsForCartWithPricingWorkflow(container).run({
      input: { cart_id: initial.id, options: eligible.map((option: any) => ({ id: option.id })) },
    }) : { result: [] }
    const options = priced.filter((option: any) => Number.isFinite(Number(option.amount ?? option.calculated_price?.calculated_amount))).map((option: any) => ({
      id: option.id, name: option.name, amount: Number(option.amount ?? option.calculated_price?.calculated_amount),
    }))
    if (!options.length) fail("No delivery method is available for this address and cart")
    options.sort((left: any, right: any) => left.amount - right.amount || left.id.localeCompare(right.id))
    const selected = input.quote.shipping_option_id || options[0].id
    if (!options.some((option: any) => option.id === selected)) fail("The selected delivery method is no longer available")
    await addShippingMethodToCartWorkflow(container).run({ input: { cart_id: initial.id, options: [{ id: selected }] } })
    const cart = await readCheckoutCart(container, initial.id)
    const quote_id = randomUUID()
    await service.updateCheckoutSessions({ id: session.id, quote_id, fingerprint: cartFingerprint(cart), expires_at: new Date(Date.now() + 15 * 60_000), state: "ready" })
    return { cart, options, quote_id }
  }, { timeout: 60 })
  return new StepResponse(result)
})
export const payLaterCheckoutWorkflow = createWorkflow("pay-later-checkout", (input: { cart_id: string; quote?: CheckoutQuoteInput; quote_id?: string }) =>
  new WorkflowResponse(checkoutStep(input))
)
