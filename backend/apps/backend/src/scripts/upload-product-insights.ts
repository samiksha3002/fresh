import { readFileSync } from "node:fs"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { ExecArgs } from "@medusajs/framework/types"
import { TESTIMONIALS_MODULE } from "../modules/testimonials"
import TestimonialsModuleService from "../modules/testimonials/service"
import insightData from "./data/product-insights-20261220.json"

export default async function uploadProductInsights({ container }: ExecArgs) {
  if (process.env.ALLOW_INSIGHT_UPLOAD !== "true") throw new MedusaError(MedusaError.Types.INVALID_DATA, "Explicit insight upload configuration is required")
  const insights = process.env.PRODUCT_INSIGHT_FILE ? JSON.parse(readFileSync(process.env.PRODUCT_INSIGHT_FILE, "utf8")) : insightData
  if (!Array.isArray(insights) || insights.length !== 300 || new Set(insights.map(row => row.id)).size !== 300) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Expected exactly 300 unique insights")
  const ids = [...new Set(insights.map(row => row.product_id))] as string[]
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: products } = await query.graph({ entity: "product", fields: ["id", "title", "handle", "status", "categories.name"], filters: { id: ids }, pagination: { take: 1000 } })
  for (const row of insights) {
    const product = products.find(p => p.id === row.product_id)
    if (!product || product.status !== "published" || row.batch_id !== "catalog-insights-20261220" || row.status !== "approved" || !/^pins_20261220_\d{4}$/.test(row.id)) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Invalid insight mapping")
    const expected = row.source_field === "title" && row.source_text === product.title
      ? `Catalog product name: ${product.title}.`
      : row.source_field === "handle" && row.source_text === product.handle
        ? `Catalog reference for ${product.title}: ${product.handle}.`
        : row.source_field === "categories.name" && product.categories?.some(category => category?.name === row.source_text)
          ? `Our catalog lists ${product.title} in ${row.source_text}.` : null
    if (!expected || row.content !== expected) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Insight differs from its catalog evidence")
  }
  const service: TestimonialsModuleService = container.resolve(TESTIMONIALS_MODULE)
  const existing = await service.listProductInsights({ batch_id: "catalog-insights-20261220" }, { take: 1000 })
  for (const row of existing) {
    const expected = insights.find(i => i.id === row.id)
    if (!expected || row.content !== expected.content || row.product_id !== expected.product_id) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Existing insight batch differs")
  }
  const remaining = insights.filter(row => !existing.some(saved => saved.id === row.id))
  // One module-service call persists the batch transactionally. Re-runs skip matching IDs.
  if (remaining.length) await service.createProductInsights(remaining)
  container.resolve(ContainerRegistrationKeys.LOGGER).info(`Product insight batch verified: ${insights.length}; inserted: ${remaining.length}`)
}
