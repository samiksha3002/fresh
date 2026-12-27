import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { payLaterCheckoutWorkflow } from "../../../../workflows/pay-later-checkout"

const schema = z.object({ cart_id: z.string().regex(/^cart_[a-zA-Z0-9]+$/), quote_id: z.string().uuid() }).strict()
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: "Refresh delivery before placing your order." })
  try {
    const { result } = await payLaterCheckoutWorkflow(req.scope).run({ input: parsed.data })
    return res.status(201).json(result)
  } catch {
    return res.status(409).json({ message: "Order creation could not be confirmed. Your cart is saved. Retry Place Order; if the total changed, refresh delivery. No payment has been collected." })
  }
}
