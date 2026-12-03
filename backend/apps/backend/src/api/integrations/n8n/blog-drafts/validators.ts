import { z } from "@medusajs/framework/zod"
import { MedusaError } from "@medusajs/framework/utils"
import type { MedusaRequest } from "@medusajs/framework/http"
import { CreateBlogPost } from "../../../blog/validators"

// Even status:"draft" is an override and is rejected. Timestamps/IDs and all
// other server-controlled or publication fields remain unknown to this schema.
export const CreateN8nBlogDraft = CreateBlogPost.omit({ status: true }).strict()
export const N8nBlogDraftQuery = z.object({}).strict()
export type CreateN8nBlogDraftInput = z.infer<typeof CreateN8nBlogDraft>

export function n8nIdempotencyKey(req: Pick<MedusaRequest, "headers" | "rawHeaders">): string {
  const key = req.headers["idempotency-key"]
  const duplicate = req.rawHeaders?.filter((value, index) => index % 2 === 0 && value.toLowerCase() === "idempotency-key").length > 1
  if (typeof key !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,199}$/.test(key) || duplicate) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Idempotency-Key must be 8–200 letters, digits, dots, underscores, colons or hyphens")
  }
  return key
}
