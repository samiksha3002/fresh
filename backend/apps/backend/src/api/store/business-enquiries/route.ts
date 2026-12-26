import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { sendBusinessEnquiryWorkflow } from "../../../workflows/send-business-enquiry"

const enquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10).max(3000),
  kind: z.enum(["enquiry", "support", "return", "consultation", "newsletter"]),
  orderNumber: z.string().trim().max(50).optional(),
  concern: z.string().trim().max(100).optional(),
  preferredTime: z.enum(["morning", "afternoon", "evening", "anytime"]).optional(),
  website: z.string().max(0).optional(),
}).strict()

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store")
  const parsed = enquirySchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ message: "Check your name, email and message (10–3000 characters)." })
  const { website, ...input } = parsed.data
  try {
    await sendBusinessEnquiryWorkflow(req.scope).run({ input })
    return res.status(201).json({ message: "Your enquiry has been delivered to Kovea Touch." })
  } catch {
    // Never return provider errors, submitted information or credentials.
    return res.status(503).json({ message: "Delivery could not be confirmed. Please email or phone Kovea Touch directly." })
  }
}
