import { isRepeatableRead, readWithRetry } from "@lib/util/catalog-read"
import { getLocaleHeader } from "@lib/util/get-locale-header"
import { GUEST_CACHE_SECONDS, GUEST_CACHE_TAG, GUEST_REVIEW_SECONDS, isGuestRender } from "@lib/util/guest-render"
import Medusa, { FetchArgs, FetchInput } from "@medusajs/js-sdk"
import { cache } from "react"

// Defaults to standard port for Medusa server
let MEDUSA_BACKEND_URL = "http://localhost:9000"

if (process.env.MEDUSA_BACKEND_URL) {
  MEDUSA_BACKEND_URL = process.env.MEDUSA_BACKEND_URL
}

export const sdk = new Medusa({
  baseUrl: MEDUSA_BACKEND_URL,
  debug: process.env.NODE_ENV === "development",
  publishableKey: process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
})

// Next.js does not share identical reads that carry a timeout, so do it here.
// Lasts for one page render only; outside a render nothing is shared.
const readsInThisRender = cache(() => new Map<string, Promise<unknown>>())

const originalFetch = sdk.client.fetch.bind(sdk.client)

sdk.client.fetch = async <T>(
  input: FetchInput,
  init?: FetchArgs
): Promise<T> => {
  const headers = init?.headers ?? {}
  let localeHeader: Record<string, string | null> | undefined
  try {
    localeHeader = await getLocaleHeader()
    headers["x-medusa-locale"] ??= localeHeader["x-medusa-locale"]
  } catch {}

  const newHeaders = {
    ...localeHeader,
    ...headers,
  }
  init = {
    ...init,
    headers: newHeaders,
  }
  // Guest pages are shared, so their catalogue reads can be too.
  if (init.cache === "no-store" && isGuestRender() && !("authorization" in newHeaders)) {
    init.cache = "force-cache"
    // Reviews are approved by hand and have no price or stock in them.
    const seconds = input === "/store/product-reviews" ? GUEST_REVIEW_SECONDS : GUEST_CACHE_SECONDS
    init.next = { revalidate: seconds, tags: [GUEST_CACHE_TAG] }
  }
  // The build has its own retries around these reads.
  if (!isRepeatableRead(input, init.method) || process.env.NEXT_PHASE === "phase-production-build") {
    return originalFetch(input, init)
  }
  const { signal: _replaced, ...options } = init
  const reads = readsInThisRender()
  const key = JSON.stringify([input, options])
  const shared = reads.get(key) as Promise<T> | undefined
  if (shared) return structuredClone(await shared)
  const result = readWithRetry((signal) => originalFetch<T>(input, { ...options, signal }))
  reads.set(key, result)
  return structuredClone(await result)
}
