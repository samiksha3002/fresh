import type { InferTypeOf } from "@medusajs/framework/types"
import type BlogPost from "./models/blog-post"

type Post = InferTypeOf<typeof BlogPost>

export type BlogDraftData = Pick<Post, "title" | "slug" | "content" | "author"> & Partial<Pick<Post,
  "excerpt" | "cover_image_url" | "cover_image_alt" | "category" | "tags" | "seo_title" | "meta_description"
>>

export type IdempotentDraftInput = {
  key_hash: string
  request_hash: string
  data: BlogDraftData
}

export type IdempotentDraftResult = {
  blog_post: Post
  replayed: boolean
}
