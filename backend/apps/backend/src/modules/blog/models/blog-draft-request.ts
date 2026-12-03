import { model } from "@medusajs/framework/utils"

// Keep receipts separate from public article DTOs. The key remains reserved even
// if an article or receipt is soft deleted; retrying must never recreate it.
const BlogDraftRequest = model.define("blog_draft_request", {
  id: model.id({ prefix: "bdr" }).primaryKey(),
  key_hash: model.text(),
  request_hash: model.text(),
  blog_post_id: model.text(),
}).indexes([
  { name: "IDX_blog_draft_request_key_hash_unique", on: ["key_hash"], unique: true, where: null },
])

export default BlogDraftRequest
