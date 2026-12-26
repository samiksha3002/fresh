import type { MedusaRequest, MedusaResponse, MedusaNextFunction } from "@medusajs/framework/http"
import { createHash } from "node:crypto"

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_EMAIL = 5
const MAX_TOTAL = 100
const hits = new Map<string, { count: number; resetAt: number }>()

const hit = (key: string, now: number) => {
  const entry = hits.get(key) ?? { count: 0, resetAt: now + WINDOW_MS }
  entry.count += 1
  hits.set(key, entry)
  return entry.count
}

// Submissions arrive through the storefront server, so req.ip is shared by all
// customers. Limit each submitted address, with a per-instance cap overall.
export function businessEnquiryLimit(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  const now = Date.now()
  for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key)

  const email = String((req.body as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase()
  if (hit("total", now) > MAX_TOTAL || hit(createHash("sha256").update(email).digest("hex"), now) > MAX_PER_EMAIL) {
    res.setHeader("Retry-After", "600")
    return res.status(429).json({ message: "Please wait before sending another enquiry." })
  }
  return next()
}
