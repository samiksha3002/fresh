import { createHash } from "node:crypto"
import { CreateN8nBlogDraft } from "../../api/integrations/n8n/blog-drafts/validators"
import type { IdempotentDraftInput } from "../../modules/blog/types"

export function n8nDraftInput(data: unknown, key: string): IdempotentDraftInput {
  const parsed = CreateN8nBlogDraft.parse(data)
  const normalized = {
    ...parsed,
    excerpt: parsed.excerpt ?? null,
    cover_image_url: parsed.cover_image_url ?? null,
    cover_image_alt: parsed.cover_image_alt ?? null,
    category: parsed.category ?? null,
    tags: parsed.tags ?? [],
    seo_title: parsed.seo_title ?? null,
    meta_description: parsed.meta_description ?? null,
  }
  const canonical = JSON.stringify(Object.fromEntries(Object.entries(normalized).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)))
  const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex")
  return { data: normalized, key_hash: hash(key), request_hash: hash(canonical) }
}
