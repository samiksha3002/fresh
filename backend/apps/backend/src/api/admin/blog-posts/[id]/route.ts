import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BLOG_MODULE } from "../../../../modules/blog"
import BlogModuleService from "../../../../modules/blog/service"
import type { UpdateBlogPostInput } from "../../../blog/validators"
import { mutateBlogPostWorkflow } from "../../../../workflows/blog/mutate-blog-post"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: BlogModuleService = req.scope.resolve(BLOG_MODULE)
  res.json({ blog_post: await service.retrieveBlogPost(req.params.id) })
}

export async function POST(req: MedusaRequest<UpdateBlogPostInput>, res: MedusaResponse) {
  const { result } = await mutateBlogPostWorkflow(req.scope).run({
    input: { action: "update", id: req.params.id, data: req.validatedBody },
  })
  res.json({ blog_post: result })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await mutateBlogPostWorkflow(req.scope).run({
    input: { action: "delete", id: req.params.id },
  })
  res.json(result)
}
