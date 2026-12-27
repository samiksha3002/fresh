import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { recordExternalPaymentWorkflow } from "../../../../../../workflows/record-external-payment"
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const parsed = z.object({ verified: z.literal(true), reference: z.string().trim().min(3).max(150) }).strict().safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: "Confirm receipt of payment and enter the external payment reference." })
  await recordExternalPaymentWorkflow(req.scope).run({ input: { order_id: req.params.id, actor_id: req.auth_context.actor_id, reference: parsed.data.reference } })
  return res.json({ recorded: true })
}
