// Reads that are safe to ask for twice: the public catalogue, and looking at one
// cart (a failed look would otherwise show it as empty). Changes to a cart,
// customers, orders, checkout and reviews (which have a fallback) are left out.
const SAFE = /^\/store\/(regions|products|product-categories|collections|blog-posts)(\/|\?|$)|^\/store\/carts\/[^/?]+$/

export function isRepeatableRead(input: unknown, method?: string) {
  return typeof input === "string" && (method ?? "GET").toUpperCase() === "GET" && SAFE.test(input)
}

// Only a slow, unreachable or failing backend is worth another try. Next.js uses
// errors with a digest for its own control flow, and a 4xx is a real answer.
function isTemporary(error: unknown) {
  const { name, status, digest } = (error ?? {}) as { name?: string; status?: number; digest?: string }
  if (digest) return false
  if (typeof status === "number") return status >= 500
  return name === "TimeoutError" || name === "AbortError" || name === "TypeError"
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * One try, then a single retry after a short random pause so that many visitors
 * do not all ask again at the same moment.
 */
export async function readWithRetry<T>(
  read: (signal: AbortSignal) => Promise<T>,
  { timeouts = [10000, 15000], deadline = Infinity }: { timeouts?: number[]; deadline?: number } = {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read(AbortSignal.timeout(Math.max(1, Math.min(timeouts[attempt], deadline - Date.now()))))
    } catch (error) {
      const wait = 300 + Math.random() * 500
      if (attempt + 1 >= timeouts.length || !isTemporary(error) || Date.now() + wait + 1000 > deadline) throw error
      await pause(wait)
    }
  }
}
