import { MedusaError } from "@medusajs/framework/utils"

export function isUniqueConflict(error: unknown): boolean {
  const value = error as { code?: string; driverException?: { code?: string }; type?: string; message?: string } | null
  return value?.code === "23505" || value?.driverException?.code === "23505" ||
    value?.type === MedusaError.Types.DUPLICATE_ERROR ||
    (value?.type === MedusaError.Types.INVALID_DATA &&
      /^(Blog draft request with key_hash:|Blog post with slug:).*, already exists\.$/.test(value.message || ""))
}
