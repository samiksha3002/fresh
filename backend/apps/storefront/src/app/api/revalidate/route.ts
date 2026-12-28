import { createHash, timingSafeEqual } from "node:crypto"
import { revalidatePath, revalidateTag } from "next/cache"
import { GUEST_CACHE_TAG } from "@lib/util/guest-render"

export const runtime = "nodejs"

const digest = (value: string) => new Uint8Array(createHash("sha256").update(value).digest())

// Call after catalogue changes to show them at once instead of within a minute
// of the next visit: POST with "Authorization: Bearer <REVALIDATE_SECRET>".
export async function POST(request: Request) {
  const reply = (status: number, body: object) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
  const secret = process.env.REVALIDATE_SECRET || ""
  // The starter template ships with a public default; never accept it.
  if (secret.length < 16) return reply(503, { error: "Set REVALIDATE_SECRET to at least 16 characters" })
  const given = request.headers.get("authorization") || ""
  if (!timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) return reply(401, { error: "Unauthorized" })
  revalidateTag("regions")
  revalidateTag(GUEST_CACHE_TAG)
  revalidatePath("/guest/[countryCode]", "layout")
  revalidatePath("/sitemap.xml")
  return reply(200, { revalidated: true })
}
