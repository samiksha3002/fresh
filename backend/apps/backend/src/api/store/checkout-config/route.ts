import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { checkoutPolicy } from "../../../lib/checkout-policy"
export async function GET(_: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  return res.json(checkoutPolicy())
}
