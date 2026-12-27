import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CHECKOUT_MODULE } from "../../../../modules/checkout"
import CheckoutModuleService from "../../../../modules/checkout/service"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "private, no-store")
  const parsed = z.object({ receipt_token: z.string().uuid() }).strict().safeParse(req.body)
  if (!parsed.success) return res.sendStatus(404)
  const [session] = await req.scope.resolve<CheckoutModuleService>(CHECKOUT_MODULE).listCheckoutSessions({ receipt_token: parsed.data.receipt_token })
  if (!session?.order_id) return res.sendStatus(404)
  const { data } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "order", filters: { id: session.order_id },
    fields: ["id", "display_id", "created_at", "currency_code", "total", "item_subtotal", "discount_total", "shipping_total", "tax_total", "shipping_address.*", "items.*", "payment_collections.status", "status"],
  })
  return res.json({ order: data[0] })
}
