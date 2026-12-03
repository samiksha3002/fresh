import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BLOG_MODULE } from "../../../modules/blog"
import BlogModuleService from "../../../modules/blog/service"
import { PublicBlogQuery } from "../../blog/validators"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { limit, offset } = PublicBlogQuery.parse(req.query)
  const service: BlogModuleService = req.scope.resolve(BLOG_MODULE)
  const [blog_posts, count] = await service.listAndCountBlogPosts({ status: "published" }, {
    take: limit, skip: offset, order: { published_at: "DESC", id: "DESC" },
  })
  res.json({ blog_posts, count, limit, offset })
}
