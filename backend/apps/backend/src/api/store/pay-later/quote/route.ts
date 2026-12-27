import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { quoteSchema } from "../../../../lib/checkout-policy"
import { payLaterCheckoutWorkflow } from "../../../../workflows/pay-later-checkout"

const schema = quoteSchema.extend({ cart_id: z.string().regex(/^cart_[a-zA-Z0-9]+$/) })
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: "Check the highlighted address fields.", fields: parsed.error.flatten().fieldErrors })
  const { cart_id, ...quote } = parsed.data
  try {
    const { result } = await payLaterCheckoutWorkflow(req.scope).run({ input: { cart_id, quote } })
    return res.json(result)
  } catch (error) {
    // Keep customer data and credentials out of delivery diagnostics.
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Unknown quote error"
    const detail = message.replace(/\b(?:https?|postgres(?:ql)?|rediss?):\/\/\S+/gi, "[redacted-url]").replace(/[^\s@]+@[^\s@]+/g, "[redacted-email]").slice(0, 500)
    req.scope.resolve(ContainerRegistrationKeys.LOGGER).warn("Pay Later quote failed for " + cart_id + ": " + detail)
    return res.status(409).json({ message: "Delivery could not be calculated. Check your address, product availability and regional store, then retry." })
  }
}
