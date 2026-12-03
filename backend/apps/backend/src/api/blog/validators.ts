import { z } from "@medusajs/framework/zod"

export const BlogStatus = z.enum(["draft", "published", "archived"])
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

const fields = {
  title: z.string().trim().min(1).max(250),
  slug: z.string().trim().min(1).max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  excerpt: optionalText(1000),
  content: z.string().trim().min(1).max(500000),
  cover_image_url: z.string().url().max(2048).refine(
    (value) => /^https?:\/\//i.test(value), "Must use HTTP or HTTPS"
  ).nullable().optional(),
  cover_image_alt: optionalText(500),
  author: z.string().trim().min(1).max(200),
  category: optionalText(100),
  tags: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  seo_title: optionalText(250),
  meta_description: optionalText(500),
  status: BlogStatus.optional(),
}

export const CreateBlogPost = z.object(fields).strict()
export const UpdateBlogPost = z.object(fields).partial().strict().refine(
  (value) => Object.keys(value).length > 0, "At least one field is required"
)
export const EmptyBlogAction = z.object({}).strict()

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
}
export const AdminBlogQuery = z.object({
  ...pagination,
  status: BlogStatus.optional(),
  q: z.string().trim().max(200).optional(),
}).strict()
export const PublicBlogQuery = z.object(pagination).strict()
export type CreateBlogPostInput = z.infer<typeof CreateBlogPost>
export type UpdateBlogPostInput = z.infer<typeof UpdateBlogPost>
