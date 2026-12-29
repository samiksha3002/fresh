// Reads that are safe to ask for twice: the public catalogue, and looking at one
// cart (a failed look would otherwise show it as empty). Changes to a cart,
// customers, orders, checkout and reviews (which have a fallback) are left out.
const SAFE = /^\/store\/(regions|products|product-categories|collections|blog-posts)(\/|\?|$)|^\/store\/carts\/[^/?]+$/

export function isRepeatableRead(input: unknown, method?: string) {
  return typeof input === "string" && (method ?? "GET").toUpperCase() === "GET" && SAFE.test(input)
}

// Catalogue reads that wait for a free place while pages are being built. Carts,
// customers, sign-in, orders, shipping and checkout are never held back.
const LIMITED = /^\/store\/(regions|products|product-categories|collections|blog-posts|product-reviews|payment-providers)(\/|\?|$)/

export function isLimitedRead(input: unknown, method?: string) {
  return typeof input === "string" && (method ?? "GET").toUpperCase() === "GET" && LIMITED.test(input)
}

// Set by the middleware for page visits. Without it nothing is held back.
export const LANE_HEADER = "x-kovea-lane"
export type Lane = "public" | "shopper"
export const isLane = (value: unknown): value is Lane => value === "public" || value === "shopper"

// Each running copy of the site has its own places, and copies cannot see each
// other. So the number of places follows the backend: it is halved whenever an
// answer is slow or fails and grows back one at a time, which every copy
// notices for itself. The lanes are separate so that crawlers opening many
// pages never use up the places of somebody who is shopping, and theirs gives
// way first.
const lanes = {
  public: { places: 2, min: 1, max: 3, queue: 150, wait: 25000, slow: 1500 },
  shopper: { places: 8, min: 3, max: 10, queue: 60, wait: 8000, slow: 3000 },
}
const newState = (places: number) => ({ places, active: 0, good: 0, cutAt: 0, waiting: [] as (() => void)[] })
const states = { public: newState(lanes.public.places), shopper: newState(lanes.shopper.places) }

function startWaiting(lane: Lane) {
  const state = states[lane]
  while (state.active < state.places && state.waiting.length) {
    state.active++
    state.waiting.shift()!()
  }
}

/** Runs a backend read once a place is free, or fails with "StoreBusy". */
export async function inLane<T>(lane: Lane, task: () => Promise<T>, deadline = Infinity): Promise<T> {
  const state = states[lane]
  const { min, max, queue, wait, slow } = lanes[lane]
  if (state.active < state.places && !state.waiting.length) state.active++
  else {
    const busy = () => Object.assign(new Error("The store is busy"), { name: "StoreBusy" })
    if (state.waiting.length >= queue) throw busy()
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        state.waiting.splice(state.waiting.indexOf(start), 1)
        reject(busy())
      }, Math.max(0, Math.min(wait, deadline - Date.now())))
      state.waiting.push(start)
    })
  }
  const started = Date.now()
  let failed = false
  try {
    return await task()
  } catch (error) {
    failed = isTemporary(error)
    throw error
  } finally {
    const took = Date.now() - started
    state.active--
    if (failed || took > slow) {
      // Several slow answers to the same overload count once.
      if (started >= state.cutAt) {
        state.places = Math.max(min, Math.floor(state.places / 2))
        state.cutAt = Date.now()
      }
      state.good = 0
    } else if (took >= 10 && ++state.good >= state.places) {
      // Faster than that came from the cache and says nothing about the backend.
      state.places = Math.min(max, state.places + 1)
      state.good = 0
    }
    startWaiting(lane)
  }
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
  { timeouts = [10000, 15000], deadline = Infinity, lane }: { timeouts?: number[]; deadline?: number; lane?: Lane } = {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      // The time limit starts with the read itself, not while waiting for a place.
      const start = () => read(AbortSignal.timeout(Math.max(1, Math.min(timeouts[attempt], deadline - Date.now()))))
      return await (lane ? inLane(lane, start, deadline) : start())
    } catch (error) {
      const wait = 300 + Math.random() * 500
      if (attempt + 1 >= timeouts.length || !isTemporary(error) || Date.now() + wait + 1000 > deadline) throw error
      await pause(wait)
    }
  }
}
