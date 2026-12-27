import type { MedusaRequest, MedusaResponse, MedusaNextFunction } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { checkoutPolicy, PAY_LATER_PROVIDER } from "../lib/checkout-policy"
import { createHash } from "node:crypto"

const hits = new Map<string, { count: number; until: number }>()
export function checkoutRateLimit(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const now = Date.now()
  for (const [key, value] of hits) if (value.until < now) hits.delete(key)
  // Per-cart limits work behind the shared storefront proxy. No addresses in memory or logs.
  const key = createHash("sha256").update(String((req.body as any)?.cart_id || req.ip)).digest("hex")
  const hit = hits.get(key) || { count: 0, until: now + 60_000 }
  hit.count++; hits.set(key, hit)
  if (hit.count > 60 || hits.size > 10_000) { res.setHeader("Retry-After", "60"); return res.status(429).json({ message: "Please wait a minute and retry." }) }
  next()
}
const orderWindows = new Map<string, { carts: Set<string>; until: number }>()
export async function checkoutCompletionLimit(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const cartId = (req.body as { cart_id?: unknown })?.cart_id
  if (typeof cartId !== "string" || !/^cart_[a-zA-Z0-9]+$/.test(cartId)) return next()
  const now = Date.now()
  for (const [key, value] of orderWindows) if (value.until <= now) orderWindows.delete(key)
  const { data } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "cart", fields: ["email"], filters: { id: cartId } })
  const email = data[0]?.email
  if (!email) return next()
  const key = createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
  const window = orderWindows.get(key) || { carts: new Set<string>(), until: now + 10 * 60_000 }
  // Retries of the same cart never consume another order attempt.
  if (!window.carts.has(cartId) && window.carts.size >= 5) {
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil((window.until - now) / 1000))))
    return res.status(429).json({ message: "Please wait before submitting another new order. You can retry an existing order." })
  }
  window.carts.add(cartId); orderWindows.set(key, window)
  next()
}
export function enforcePaymentMode(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const manual = checkoutPolicy().mode === "pay_later"
  if ((manual && req.path.endsWith("/complete")) ||
      (manual && (req.body as any)?.provider_id !== PAY_LATER_PROVIDER) ||
      (!manual && (req.body as any)?.provider_id === PAY_LATER_PROVIDER)) {
    return res.status(409).json({ message: "Use the enabled checkout payment method." })
  }
  next()
}
export async function requireVerifiedPayment(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const { data } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "order", filters: { id: req.params.id }, fields: ["metadata", "payment_collections.*"],
  })
  const order = data[0] as any
  if (order?.metadata?.checkout_payment_mode === "pay_later" && (!order.payment_collections?.length || order.payment_collections.some((collection: any) => collection.status !== "completed"))) {
    return res.status(409).json({ message: "Verify and record the external payment before fulfillment." })
  }
  next()
}
