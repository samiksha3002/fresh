import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { RS_MARKET_POLICY, rsImportedIds } from "../../../lib/rs-market-policy"

export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  res.json({ policy: RS_MARKET_POLICY, restricted_product_count: rsImportedIds.size, enforcement: ["product_list", "product_detail", "cart_mutation", "checkout_completion", "pay_later"] })
}
