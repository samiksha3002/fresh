import { isLimitedRead, isRepeatableRead, readWithRetry } from "@lib/util/catalog-read"
import { getLocaleHeader } from "@lib/util/get-locale-header"
import { GUEST_CACHE_SECONDS, GUEST_CACHE_TAG, isGuestRender } from "@lib/util/guest-render"
import { requestLane } from "@lib/util/request-lane"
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

// Many shared pages opened together ask for the same things at the same moment.
// They hold nothing personal, so one answer serves all of them. Only reads that
// are still running are kept.
const guestReads = new Map<string, Promise<unknown>>()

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
    init.next = { revalidate: GUEST_CACHE_SECONDS, tags: [GUEST_CACHE_TAG] }
  } else if (
    init.cache === "force-cache" && isGuestRender() &&
    typeof init.next?.revalidate === "number" && init.next.revalidate < GUEST_CACHE_SECONDS
  ) {
    // One short-lived read would make Next.js rebuild the whole page that often.
    init.next = { ...init.next, revalidate: GUEST_CACHE_SECONDS }
  }
  // The build has its own retries around these reads.
  const building = process.env.NEXT_PHASE === "phase-production-build"
  const repeatable = isRepeatableRead(input, init.method)
  const lane = !building && isLimitedRead(input, init.method) ? await requestLane() : undefined
  if (building || (!repeatable && !lane)) {
    return originalFetch(input, init)
  }
  const { signal: _replaced, ...options } = init
  const reads = readsInThisRender()
  const key = JSON.stringify([input, options])
  const shared = reads.get(key) as Promise<T> | undefined
  if (shared) return structuredClone(await shared)
  const shareable = lane === "public" && isGuestRender() && !("authorization" in newHeaders)
  let result = shareable ? (guestReads.get(key) as Promise<T> | undefined) : undefined
  if (!result) {
    result = readWithRetry(
      (signal) => originalFetch<T>(input, { ...options, signal }),
      repeatable ? { lane } : { lane, timeouts: [10000] }
    )
    if (shareable) {
      guestReads.set(key, result)
      const forget = () => guestReads.delete(key)
      result.then(forget, forget)
    }
  }
  reads.set(key, result)
  return structuredClone(await result)
}
