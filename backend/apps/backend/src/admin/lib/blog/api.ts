import type { ArticlePayload, BlogPost, BlogStatus } from "./types"

export class BlogApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

export async function blogRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/admin/blog-posts${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message = response.status === 401 ? "Your session has expired. Sign in again to continue."
      : response.status === 403 ? "You do not have permission to manage articles."
      : response.status === 409 ? "This slug is already in use. Choose another slug."
      : body?.message || `The request failed (${response.status}). Please try again.`
    throw new BlogApiError(message, response.status)
  }
  return body as T
}

export const blogApi = {
  list: (query: { q: string; status: BlogStatus | "all"; offset: number }, signal?: AbortSignal) => {
    const params = new URLSearchParams({ limit: "20", offset: String(query.offset) })
    if (query.q.trim()) params.set("q", query.q.trim())
    if (query.status !== "all") params.set("status", query.status)
    return blogRequest<{ blog_posts: BlogPost[]; count: number }>(`?${params}`, { signal })
  },
  retrieve: (id: string, signal?: AbortSignal) => blogRequest<{ blog_post: BlogPost }>(`/${encodeURIComponent(id)}`, { signal }),
  save: (id: string | undefined, data: ArticlePayload) => blogRequest<{ blog_post: BlogPost }>(id ? `/${encodeURIComponent(id)}` : "", { method: "POST", body: JSON.stringify(data) }),
  action: (id: string, action: "publish" | "unpublish" | "archive") => blogRequest<{ blog_post: BlogPost }>(
    `/${encodeURIComponent(id)}${action === "archive" ? "" : `/${action}`}`,
    { method: "POST", body: JSON.stringify(action === "archive" ? { status: "archived" } : {}) }
  ),
  remove: (id: string) => blogRequest<{ id: string; deleted: boolean }>(`/${encodeURIComponent(id)}`, { method: "DELETE" }),
}

export function blogError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again."
}
