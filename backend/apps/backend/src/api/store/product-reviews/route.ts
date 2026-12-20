import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { TESTIMONIALS_MODULE } from "../../../modules/testimonials"
import TestimonialsModuleService from "../../../modules/testimonials/service"
import { submitProductReviewWorkflow } from "../../../workflows/submit-product-review"

const productId = z.string().regex(/^prod_\w+$/).max(100)
const submission = z.object({
  product_id: productId,
  customer_name: z.string().trim().min(1).max(100),
  customer_email: z.string().trim().toLowerCase().email().max(254),
  rating: z.number().int().min(1).max(5),
  review: z.string().trim().min(10).max(3000),
  website: z.string().max(0).optional(),
})

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const id = productId.safeParse(req.query.product_id)
  if (!id.success) return res.status(400).json({ message: "A valid product_id is required" })
  const service: TestimonialsModuleService = req.scope.resolve(TESTIMONIALS_MODULE)
  const [testimonials, count] = await service.listAndCountTestimonials({ product_id: id.data, status: "approved", source: "customer" }, {
    take: 7, order: { created_at: "DESC", id: "DESC" },
    select: ["id", "customer_name", "rating", "review", "product_id", "created_at"],
  })
  const insights = await service.listProductInsights({ product_id: id.data, status: "approved" }, {
    take: 7, order: { id: "ASC" }, select: ["id", "content", "source_field"],
  })
  res.setHeader("Cache-Control", "no-store")
  return res.json({ testimonials, count, insights })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = submission.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: "Enter your name, valid email, whole-number rating (1–5), and feedback (10–3000 characters)." })
  const { website, ...input } = parsed.data
  const { result } = await submitProductReviewWorkflow(req.scope).run({ input })
  return res.status(201).json({ id: result.id, message: "Thank you. Your review will appear after approval." })
}
