import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BLOG_MODULE } from "../../../modules/blog"
import BlogModuleService from "../../../modules/blog/service"
import { AdminBlogQuery, type CreateBlogPostInput } from "../../blog/validators"
import { mutateBlogPostWorkflow } from "../../../workflows/blog/mutate-blog-post"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { limit, offset, status, q } = AdminBlogQuery.parse(req.query)
  const service: BlogModuleService = req.scope.resolve(BLOG_MODULE)
  const pattern = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : undefined
  const filters = {
    ...(status && { status }),
    ...(pattern && { $or: [
      { title: { $ilike: pattern } },
      { slug: { $ilike: pattern } },
      { author: { $ilike: pattern } },
      { category: { $ilike: pattern } },
    ] }),
  }
  const [blog_posts, count] = await service.listAndCountBlogPosts(filters, {
    take: limit, skip: offset, order: { created_at: "DESC", id: "DESC" },
  })
  res.json({ blog_posts, count, limit, offset })
}

export async function POST(req: MedusaRequest<CreateBlogPostInput>, res: MedusaResponse) {
  const { result } = await mutateBlogPostWorkflow(req.scope).run({
    input: { action: "create", data: req.validatedBody },
  })
  res.status(201).json({ blog_post: result })
}
