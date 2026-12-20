import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import type { RemoteQueryFunction } from "@medusajs/framework/types"
import { TESTIMONIALS_MODULE } from "../modules/testimonials"
import TestimonialsModuleService from "../modules/testimonials/service"

type ReviewInput = { customer_name: string; customer_email: string; rating: number; review: string; product_id: string }

const submitProductReviewStep = createStep("submit-product-review", async (input: ReviewInput, { container }) => {
  const query = container.resolve<Omit<RemoteQueryFunction, symbol>>(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "product", fields: ["id", "status"], filters: { id: input.product_id } })
  if (!data[0] || data[0].status !== "published") throw new MedusaError(MedusaError.Types.NOT_FOUND, "Product not found")
  const service: TestimonialsModuleService = container.resolve(TESTIMONIALS_MODULE)
  const pending = await service.listTestimonials({ product_id: input.product_id, customer_email: input.customer_email, status: "pending" }, { take: 1 })
  if (pending.length) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Your review for this product is already awaiting approval.")
  const recent = await service.listTestimonials({ customer_email: input.customer_email, created_at: { $gte: new Date(Date.now() - 86400000) } }, { take: 10 })
  if (recent.length >= 10) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Please try again tomorrow.")
  const testimonial = await service.createTestimonials({ ...input, source: "customer", status: "pending", is_featured: false })
  return new StepResponse({ id: testimonial.id }, testimonial.id)
}, async (id, { container }) => {
  if (id) await (container.resolve(TESTIMONIALS_MODULE) as TestimonialsModuleService).deleteTestimonials(id)
})

export const submitProductReviewWorkflow = createWorkflow("submit-product-review", (input: ReviewInput) => {
  return new WorkflowResponse(submitProductReviewStep(input))
})
