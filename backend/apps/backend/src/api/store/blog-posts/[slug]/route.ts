import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { BLOG_MODULE } from "../../../../modules/blog"
import BlogModuleService from "../../../../modules/blog/service"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: BlogModuleService = req.scope.resolve(BLOG_MODULE)
  const [blog_post] = await service.listBlogPosts({ slug: req.params.slug, status: "published" }, { take: 1 })
  if (!blog_post) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Blog post not found")
  res.json({ blog_post })
}
