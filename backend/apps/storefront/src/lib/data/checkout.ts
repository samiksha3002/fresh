import "server-only"
import { getAuthHeaders } from "./cookies"

export async function checkoutRequest(path: string, body?: unknown) {
  const backend = process.env.MEDUSA_BACKEND_URL || process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
  if (!backend || !process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) throw new Error("Checkout is unavailable")
  return fetch(backend + "/store/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "x-publishable-api-key": process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY, ...await getAuthHeaders() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store", signal: AbortSignal.timeout(90_000),
  })
}
export async function getCheckoutConfig(): Promise<{ mode: "pay_later" | "online" }> {
  const response = await checkoutRequest("checkout-config")
  if (response.status === 404) return { mode: "online" }
  if (!response.ok) throw new Error("Checkout configuration could not be loaded")
  return response.json()
}
