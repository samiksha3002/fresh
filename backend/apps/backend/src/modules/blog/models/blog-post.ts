import { model } from "@medusajs/framework/utils"

const BlogPost = model.define("blog_post", {
  id: model.id({ prefix: "blog" }).primaryKey(),
  title: model.text(),
  slug: model.text().unique(),
  excerpt: model.text().nullable(),
  content: model.text(),
  cover_image_url: model.text().nullable(),
  cover_image_alt: model.text().nullable(),
  author: model.text(),
  category: model.text().nullable(),
  tags: model.array().default([]),
  seo_title: model.text().nullable(),
  meta_description: model.text().nullable(),
  status: model.enum(["draft", "published", "archived"]).default("draft"),
  published_at: model.dateTime().nullable(),
}).indexes([
  { on: ["status", "published_at"], where: "deleted_at IS NULL" },
])

export default BlogPost
