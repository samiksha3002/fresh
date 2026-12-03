import "server-only"
import { cache } from "react"
import { unstable_rethrow } from "next/navigation"
import { sdk } from "@lib/config"
import { BLOG_PAGE_SIZE, isPublishedArticle, validBlogSlug } from "@lib/util/blog"
import type { BlogPost } from "@lib/util/blog"

export class BlogUnavailableError extends Error {
  constructor() { super("The journal is temporarily unavailable. Please try again shortly.") }
}

// Public editorial data must reflect unpublishing immediately. React cache only
// deduplicates identical reads within a render; no cookies or admin credentials.
export const listBlogPosts = cache(async (offset = 0, limit = BLOG_PAGE_SIZE): Promise<{ blog_posts: BlogPost[]; count: number }> => {
  if (!Number.isInteger(offset) || offset < 0 || offset > 1000000 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new BlogUnavailableError()
  try {
    const data = await sdk.client.fetch<{ blog_posts: unknown[]; count: number }>("/store/blog-posts", {
      method: "GET", query: { limit, offset }, cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    if (!Array.isArray(data?.blog_posts) || !data.blog_posts.every(isPublishedArticle) || !Number.isSafeInteger(data.count) || data.count < data.blog_posts.length) throw new BlogUnavailableError()
    return { blog_posts: data.blog_posts, count: data.count }
  } catch (error) {
    unstable_rethrow(error)
    throw new BlogUnavailableError()
  }
})

export const retrieveBlogPost = cache(async (slug: string): Promise<BlogPost | null> => {
  if (!validBlogSlug(slug)) return null
  try {
    const data = await sdk.client.fetch<{ blog_post: unknown }>(`/store/blog-posts/${encodeURIComponent(slug)}`, {
      method: "GET", cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    const status = (data?.blog_post as { status?: string } | undefined)?.status
    if (status === "draft" || status === "archived") return null
    if (!isPublishedArticle(data?.blog_post) || data.blog_post.slug !== slug) throw new BlogUnavailableError()
    return data.blog_post
  } catch (error) {
    unstable_rethrow(error)
    if ((error as { status?: number })?.status === 404) return null
    throw new BlogUnavailableError()
  }
})

export async function allPublishedBlogPosts(): Promise<BlogPost[]> {
  const posts: BlogPost[] = []
  const seen = new Set<string>()
  for (let offset = 0; offset <= 1000000; offset += 100) {
    const { blog_posts, count } = await listBlogPosts(offset, 100)
    for (const post of blog_posts) {
      if (seen.has(post.slug)) throw new BlogUnavailableError()
      seen.add(post.slug)
      posts.push(post)
    }
    if (offset + blog_posts.length >= count) return posts
    if (!blog_posts.length) throw new BlogUnavailableError()
  }
  throw new BlogUnavailableError()
}
