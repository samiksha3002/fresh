import "server-only"
import { createHash, timingSafeEqual } from "node:crypto"
import { CANONICAL_ORIGIN } from "./canonical-url"

// Public ownership proof; this is intentionally separate from the submission secret.
export const INDEXNOW_KEY = "701f528bfe2dd614dd1edc295fe30246"
export const INDEXNOW_KEY_PATH = "/indexnow-key.txt"
const endpoint = "https://api.indexnow.org/indexnow"
const staticPages = new Set([
  "store",
  "blog",
  "about",
  "contact",
  "faq",
  "privacy-policy",
  "shipping-policy",
  "refund-policy",
  "terms-of-service",
])
type Change = { url: string; action: "updated" | "deleted" }

export function authorizedIndexNow(header: string | null) {
  const secret = process.env.INDEXNOW_SUBMISSION_SECRET
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer "))
    return false
  const hash = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(
    Uint8Array.from(hash(header.slice(7))),
    Uint8Array.from(hash(secret))
  )
}

export function approvedChanges(value: unknown): Change[] | null {
  if (!value || typeof value !== "object") return null
  const body = value as { approved?: unknown; changes?: unknown }
  if (
    body.approved !== true ||
    !Array.isArray(body.changes) ||
    !body.changes.length ||
    body.changes.length > 100
  )
    return null
  const unique = new Map<string, Change>()
  for (const row of body.changes) {
    if (
      !row ||
      typeof row.url !== "string" ||
      row.url.length > 2048 ||
      !["updated", "deleted"].includes(row.action)
    )
      return null
    let url: URL
    try {
      url = new URL(row.url)
    } catch {
      return null
    }
    if (
      url.origin !== CANONICAL_ORIGIN ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.href !== row.url
    )
      return null
    const parts = url.pathname.split("/").slice(1)
    const country = parts.shift()
    if (!["us", "gb", "au"].includes(country || "")) return null
    if (parts.length) {
      if (parts.length === 1 && staticPages.has(parts[0])) {
        /* public static page */
      } else if (
        parts.length === 2 &&
        ["products", "blog", "collections"].includes(parts[0]) &&
        /^[a-z0-9][a-z0-9-]*$/.test(parts[1])
      ) {
        /* public detail page */
      } else if (
        parts.length >= 2 &&
        parts[0] === "categories" &&
        parts
          .slice(1)
          .every(
            (part) =>
              /^[a-z0-9][a-z0-9%&-]*$/.test(part) &&
              !/%(?:2f|5c|2e)/i.test(part)
          )
      ) {
        /* public category hierarchy */
      } else return null
    }
    if (unique.has(url.href) && unique.get(url.href)!.action !== row.action)
      return null
    unique.set(url.href, { url: url.href, action: row.action })
  }
  return Array.from(unique.values())
}

export async function limitedJson(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new Error("Missing body")
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 32768) {
        await reader.cancel()
        throw new Error("Body too large")
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return JSON.parse(new TextDecoder().decode(bytes))
}

const requestOptions = () => ({
  cache: "no-store" as const,
  redirect: "manual" as const,
  signal: AbortSignal.timeout(10000),
})
function attribute(tag: string, name: string) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1]
}
async function verifyPublicChange(change: Change) {
  const response = await fetch(change.url, requestOptions())
  if (change.action === "deleted") {
    if (![404, 410].includes(response.status))
      throw new Error("Removal not public")
    return
  }
  if (
    response.status !== 200 ||
    !response.headers.get("content-type")?.includes("text/html") ||
    /noindex|\bnone\b/i.test(response.headers.get("x-robots-tag") || "")
  )
    throw new Error("Page not indexable")
  const html = await response.text()
  const canonical = (html.match(/<link\b[^>]*>/gi) || []).find(
    (tag) => attribute(tag, "rel") === "canonical"
  )
  const excluded = (html.match(/<meta\b[^>]*>/gi) || []).some(
    (tag) =>
      /^(robots|googlebot|bingbot)$/i.test(attribute(tag, "name") || "") &&
      /noindex|\bnone\b/i.test(attribute(tag, "content") || "")
  )
  if (!canonical || attribute(canonical, "href") !== change.url || excluded)
    throw new Error("Page not canonical and indexable")
}

// A bounded process-local guard prevents accidental concurrent repeats. No DB writes.
const completed = new Map<string, { time: number; status: number }>()
const active = new Map<string, Promise<number>>()
let recent: number[] = []
export async function submitApprovedChanges(changes: Change[]) {
  const now = Date.now()
  for (const [key, time] of Array.from(completed.entries()))
    if (now - time.time > 60000) completed.delete(key)
  const batch = JSON.stringify(
    [...changes].sort((a, b) => a.url.localeCompare(b.url))
  )
  if (completed.has(batch)) return completed.get(batch)!.status
  if (active.has(batch)) return active.get(batch)!
  recent = recent.filter((time) => now - time < 60000)
  if (recent.length >= 10) return 429
  recent.push(now)
  const submission = (async () => {
    const proof = await fetch(
      `${CANONICAL_ORIGIN}${INDEXNOW_KEY_PATH}`,
      requestOptions()
    )
    if (
      proof.status !== 200 ||
      !proof.headers.get("content-type")?.includes("text/plain") ||
      (await proof.text()).trim() !== INDEXNOW_KEY
    )
      throw new Error("Ownership proof not public")
    // Validate every change before submitting any URL. Only the fixed canonical host is fetched.
    for (const change of changes) await verifyPublicChange(change)
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(CANONICAL_ORIGIN).host,
        key: INDEXNOW_KEY,
        keyLocation: `${CANONICAL_ORIGIN}${INDEXNOW_KEY_PATH}`,
        urlList: changes.map((change) => change.url),
      }),
      ...requestOptions(),
    })
    if (![200, 202].includes(response.status))
      throw new Error("IndexNow rejected submission")
    completed.set(batch, { time: Date.now(), status: response.status })
    return response.status
  })()
  active.set(batch, submission)
  try {
    return await submission
  } finally {
    active.delete(batch)
  }
}
