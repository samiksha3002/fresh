import type { ArticleForm, ArticlePayload, BlogPost } from "./types"

export const emptyArticle: ArticleForm = {
  title: "", slug: "", excerpt: "", content: "", cover_image_url: "", cover_image_alt: "",
  author: "", category: "", tags: "", seo_title: "", meta_description: "",
}

export function articleForm(post?: BlogPost): ArticleForm {
  if (!post) return { ...emptyArticle }
  return Object.fromEntries(Object.keys(emptyArticle).map((key) => [key,
    key === "tags" ? post.tags.join(", ") : post[key as keyof ArticleForm] ?? "",
  ])) as ArticleForm
}

export function suggestSlug(title: string) {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 200).replace(/-+$/, "")
}

export function articlePayload(form: ArticleForm): ArticlePayload {
  const values = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]))
  return {
    ...values,
    tags: [...new Set(form.tags.split(",").map((tag) => tag.trim()).filter(Boolean))],
    ...Object.fromEntries(["excerpt", "cover_image_url", "cover_image_alt", "category", "seo_title", "meta_description"]
      .map((key) => [key, values[key] || null])),
  } as ArticlePayload
}

export function validateArticle(form: ArticleForm): Partial<Record<keyof ArticleForm, string>> {
  const errors: Partial<Record<keyof ArticleForm, string>> = {}
  const limits: Record<keyof ArticleForm, number> = {
    title: 250, slug: 200, excerpt: 1000, content: 500000, cover_image_url: 2048,
    cover_image_alt: 500, author: 200, category: 100, tags: 0, seo_title: 250, meta_description: 500,
  }
  for (const key of Object.keys(limits) as (keyof ArticleForm)[]) {
    if (limits[key] && form[key].trim().length > limits[key]) errors[key] = `Use ${limits[key]} characters or fewer.`
  }
  for (const key of ["title", "slug", "content", "author"] as const) {
    if (!form[key].trim()) errors[key] = "This field is required."
  }
  if (form.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
    errors.slug = "Use lowercase letters, numbers and single hyphens."
  }
  if (form.cover_image_url.trim()) {
    try {
      const url = new URL(form.cover_image_url.trim())
      if (!["http:", "https:"].includes(url.protocol)) errors.cover_image_url = "Use a valid HTTP or HTTPS URL."
    } catch { errors.cover_image_url = "Use a valid HTTP or HTTPS URL." }
  }
  const tags = articlePayload(form).tags
  if (tags.length > 30 || tags.some((tag) => tag.length > 100)) errors.tags = "Use up to 30 tags, each 100 characters or fewer."
  return errors
}
