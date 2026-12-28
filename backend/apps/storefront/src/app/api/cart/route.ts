import { addToCart, retrieveCart } from "@lib/data/cart"
import { getCartId } from "@lib/data/cookies"
import {
  ADDING_COOKIE,
  ADDING_SECONDS,
  countItems,
  readAdding,
} from "@lib/util/adding-marker"
import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const respond = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  })

function sameOrigin(request: NextRequest) {
  try {
    return (
      new URL(request.headers.get("origin") || "").host ===
      request.headers.get("host")
    )
  } catch {
    return false
  }
}

// How many items the visitor's cart holds right now.
export async function GET() {
  const cart = await retrieveCart(undefined, "id,items.quantity")
  if (!cart && (await getCartId()))
    return respond({ message: "Cart unavailable" }, 503)
  const count = countItems(cart)
  const marker = (await cookies()).get(ADDING_COOKIE)?.value
  return respond({ count, adding: readAdding(marker, count) })
}

// Unlike a server action, this neither renders the page again nor is lost when
// the visitor opens another page before it has finished.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request))
    return respond({ message: "Invalid request origin." }, 403)
  const body = await request.json().catch(() => null)
  const { variantId, quantity, countryCode } = body || {}
  if (
    typeof variantId !== "string" ||
    !/^variant_[A-Za-z0-9]{1,80}$/.test(variantId) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 9999 ||
    !["us", "gb", "au"].includes(countryCode)
  )
    return respond({ message: "Invalid cart item." }, 400)

  const store = await cookies()
  try {
    const cart = await addToCart({ variantId, quantity, countryCode })
    store.delete(ADDING_COOKIE)
    return respond({ cart })
  } catch {
    store.set(ADDING_COOKIE, "failed", {
      path: "/",
      maxAge: ADDING_SECONDS,
      sameSite: "lax",
    })
    return respond({ message: "Could not add this item." }, 409)
  }
}
