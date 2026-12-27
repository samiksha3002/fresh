import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { CHECKOUT_MODULE } from "../../../../../../modules/checkout"
import CheckoutModuleService from "../../../../../../modules/checkout/service"
import { retryOrderEmailWorkflow } from "../../../../../../workflows/retry-order-email"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const rows = await req.scope.resolve<CheckoutModuleService>(CHECKOUT_MODULE).listOrderEmails({ order_id: req.params.id })
  return res.json({ notifications: rows.map(({ id, audience, state, attempts, last_error }) => ({ id, audience, state, attempts, last_error })) })
}
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const parsed = z.object({ id: z.string(), resolution: z.enum(["retry", "confirmed_delivered", "confirmed_not_delivered"]).default("retry") }).strict().safeParse(req.body)
  if (!parsed.success) return res.sendStatus(400)
  await retryOrderEmailWorkflow(req.scope).run({ input: { ...parsed.data, order_id: req.params.id } })
  return res.json({ queued: true })
}
