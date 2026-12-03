import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { mutateBlogPostWorkflow } from "../../../../workflows/blog/mutate-blog-post"
import { assertN8nBlogDraftToken } from "./auth"
import { CreateN8nBlogDraft, N8nBlogDraftQuery, n8nIdempotencyKey } from "./validators"
import type { CreateN8nBlogDraftInput } from "./validators"

export async function POST(req: MedusaRequest<CreateN8nBlogDraftInput>, res: MedusaResponse) {
  // Defense in depth: the handler also fails closed if mounted without middleware.
  assertN8nBlogDraftToken(req)
  N8nBlogDraftQuery.parse(req.query)
  const data = CreateN8nBlogDraft.parse(req.validatedBody)
  const { result } = await mutateBlogPostWorkflow(req.scope).run({
    input: { action: "create", data, n8n: { idempotencyKey: n8nIdempotencyKey(req) } },
  })
  if (!result || !("blog_post" in result)) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, "Could not create the blog draft")
  const post = result.blog_post
  res.setHeader("Cache-Control", "no-store")
  res.status(result.replayed ? 200 : 201).json({
    id: post.id, slug: post.slug, status: post.status,
    admin_edit_url: `/app/blog-posts/${encodeURIComponent(post.id)}`,
    replayed: result.replayed,
  })
}
