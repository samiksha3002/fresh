import type { MedusaRequest, MedusaResponse, MedusaNextFunction } from "@medusajs/framework/http"
import { assertCartMarket, countryProductExclusions } from "../workflows/rs-market-eligibility"

export async function restrictProductMarkets(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  const blocked = await countryProductExclusions(req.scope, req.query)
  if (blocked.length) {
    // Method-scoped middleware runs after Medusa's validation. Conjunction keeps
    // every existing channel, status, search, category and requested-ID filter.
    req.filterableFields = { ...req.filterableFields,
      $and: [...((req.filterableFields as any).$and || []), { id: { $nin: blocked } }],
    } as any
  }
  next()
}

export async function restrictCartMarkets(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  await assertCartMarket(req.scope, req.params.id, req.body as Record<string, any>)
  next()
}
