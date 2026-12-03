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
  status: "published"
  created_at: string
  updated_at: string
  published_at: string
}

export const BLOG_PAGE_SIZE = 12
export const validBlogSlug = (slug: string) => slug.length <= 200 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)

export function isPublishedArticle(value: unknown): value is BlogPost {
  if (!value || typeof value !== "object") return false
  const post = value as Record<string, unknown>
  return post.status === "published" &&
    ["id", "title", "slug", "content", "author"].every((key) => typeof post[key] === "string" && (post[key] as string).trim().length > 0) &&
    validBlogSlug(post.slug as string) &&
    ["created_at", "updated_at", "published_at"].every((key) => typeof post[key] === "string" && Number.isFinite(Date.parse(post[key] as string))) &&
    ["excerpt", "cover_image_url", "cover_image_alt", "category", "seo_title", "meta_description"].every((key) => post[key] === null || typeof post[key] === "string") &&
    Array.isArray(post.tags) && post.tags.every((tag) => typeof tag === "string")
}

export function safeBlogImage(value: string | null | undefined): string | null {
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value)) return null
  try {
    const url = new URL(value)
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch { return null }
}

export function blogPageNumber(value?: string | string[]): number | null {
  if (value === undefined) return 1
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null
  const page = Number(value)
  return Number.isSafeInteger(page) && (page - 1) * BLOG_PAGE_SIZE <= 1000000 ? page : null
}

export function blogDate(date: string): string {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date))
}

export function readingMinutes(content: string): number {
  return Math.max(1, Math.ceil(content.trim().split(/\s+/).length / 220))
}

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")
}
