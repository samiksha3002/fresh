import { createHash, timingSafeEqual } from "node:crypto"
import { MedusaError } from "@medusajs/framework/utils"
import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

export function assertN8nBlogDraftToken(req: Pick<MedusaRequest, "headers" | "rawHeaders">): void {
  const expected = process.env.N8N_BLOG_DRAFT_TOKEN
  const header = req.headers.authorization
  const duplicate = req.rawHeaders?.filter((value, index) => index % 2 === 0 && value.toLowerCase() === "authorization").length > 1
  const match = typeof header === "string" ? /^Bearer ([\x21-\x7e]{1,4096})$/i.exec(header) : null
  if (!expected || !/^[\x21-\x7e]{32,4096}$/.test(expected) || !match || duplicate) {
    throw new MedusaError(MedusaError.Types.UNAUTHORIZED, "Unauthorized")
  }
  // Hashes have equal length, avoiding a length-dependent comparison or copying
  // any secret into exceptions, logs, workflow inputs or persistent storage.
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest()
  if (!timingSafeEqual(digest(expected), digest(match[1]))) {
    throw new MedusaError(MedusaError.Types.UNAUTHORIZED, "Unauthorized")
  }
}

export function authenticateN8nBlogDraft(req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) {
  res.setHeader("Cache-Control", "no-store")
  try { assertN8nBlogDraftToken(req); next() } catch (error) { next(error) }
}
