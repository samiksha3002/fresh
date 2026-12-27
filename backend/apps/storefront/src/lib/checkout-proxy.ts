import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { revalidateTag } from "next/cache"
import { checkoutRequest } from "./data/checkout"
import { getCartId, getCacheTag, removeCartId } from "./data/cookies"

export async function checkoutProxy(request: NextRequest, action: "quote" | "complete") {
  const respond = (data: unknown, status: number) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  let sameOrigin = false
  try {
    const parsed = new URL(origin || "")
    sameOrigin = parsed.origin === origin && parsed.host === host && parsed.protocol === request.nextUrl.protocol
  } catch {}
  if (!sameOrigin) return respond({ message: "Invalid request origin." }, 403)
  if (!request.headers.get("content-type")?.startsWith("application/json")) return respond({ message: "JSON required." }, 415)
  try {
    let length = 0
    const chunks: Uint8Array[] = []
    const reader = request.body?.getReader()
    if (!reader) return respond({ message: "Request body required." }, 400)
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > 16000) { await reader.cancel(); return respond({ message: "Request too large." }, 413) }
      chunks.push(value)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    const cookieStore = await cookies()
    const cart_id = await getCartId()
    if (!cart_id && action === "complete" && cookieStore.get("_kovea_receipt")) return respond({ received: true }, 201)
    if (!cart_id) return respond({ message: "Your cart is unavailable. Return to your cart and retry." }, 409)
    // Never accept a cart ID supplied by the browser body.
    delete body.cart_id
    const response = await checkoutRequest("pay-later/" + action, { ...body, cart_id })
    const result = await response.json()
    if (!response.ok) return respond({ message: result.message || "Checkout could not be completed.", fields: result.fields }, [400, 409, 429].includes(response.status) ? response.status : 503)
    if (action === "complete") {
      if (typeof result.receipt_token !== "string") throw new Error("Missing receipt")
      cookieStore.set("_kovea_receipt", result.receipt_token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 })
      // Cart is retained on every failure, including ambiguous backend timeouts.
      await removeCartId()
      const tag = await getCacheTag("carts")
      if (tag) revalidateTag(tag)
      return respond({ received: true }, 201)
    }
    return respond(result, 200)
  } catch {
    return respond({ message: action === "complete" ? "Order creation could not be confirmed. Retry Place Order to recover your order. No payment has been collected." : "Delivery could not be calculated. Your information is preserved; please retry." }, 503)
  }
}
