export type BlogStatus = "draft" | "published" | "archived"

export type BlogPost = {
  id: string
  title: string
  slug: string
  excerpt: string | null
  content: string
  cover_image_url: string | null
  cover_image_alt: string | null
  author: string
  category: string | null
  tags: string[]
  seo_title: string | null
  meta_description: string | null
  status: BlogStatus
  created_at: string
  updated_at: string
  published_at: string | null
}

export type ArticleForm = Record<
  "title" | "slug" | "excerpt" | "content" | "cover_image_url" | "cover_image_alt" |
  "author" | "category" | "tags" | "seo_title" | "meta_description", string
>

export type ArticlePayload = Omit<ArticleForm, "tags" | "excerpt" | "cover_image_url" | "cover_image_alt" | "category" | "seo_title" | "meta_description"> & {
  tags: string[]
  excerpt: string | null
  cover_image_url: string | null
  cover_image_alt: string | null
  category: string | null
  seo_title: string | null
  meta_description: string | null
}
