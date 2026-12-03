import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { mutateBlogPostWorkflow } from "../../../../../workflows/blog/mutate-blog-post"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await mutateBlogPostWorkflow(req.scope).run({
    input: { action: "unpublish", id: req.params.id },
  })
  res.json({ blog_post: result })
}
