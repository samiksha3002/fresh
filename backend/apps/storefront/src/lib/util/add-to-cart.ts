import type { HttpTypes } from "@medusajs/types"
import { useSyncExternalStore } from "react"
import {
  ADDING_COOKIE,
  ADDING_SECONDS,
  addingValue,
  countItems,
} from "./adding-marker"

type Input = { variantId: string; quantity: number; countryCode: string }
// saved: items in the cart according to the last finished request. It stands
// until the page itself shows the same number.
type State = { pending: number; saved: number | null }

const initial: State = { pending: 0, saved: null }
let state = initial
let rendered = 0
let queue: Promise<unknown> = Promise.resolve()
let last: { variantId: string; at: number } | null = null
const listeners = new Set<() => void>()

function update(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useCartActivity = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => initial
  )

export const setRenderedCount = (count: number) => {
  rendered = count
}
export const setSavedCount = (saved: number | null) => update({ saved })

// The first item replaces the shared page with the visitor's own, which starts
// the product form again. This keeps its confirmation on screen.
export const recentlyAdded = (ids: string[]) =>
  !!last && Date.now() - last.at < 2500 && ids.includes(last.variantId)

export async function readCartCount(): Promise<{
  count: number
  adding: "adding" | "failed" | null
} | null> {
  try {
    const response = await fetch("/api/cart", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

const setMarker = () => {
  document.cookie = `${ADDING_COOKIE}=${addingValue(
    state.saved ?? rendered
  )}; path=/; max-age=${ADDING_SECONDS}; samesite=lax`
}
export const clearMarker = () => {
  document.cookie = `${ADDING_COOKIE}=; path=/; max-age=0; samesite=lax`
}

export const ADDED = "Added to your cart."
const NOT_ADDED = "Not added, please try again."
const UNCONFIRMED =
  "We couldn't confirm this. Please check your cart before trying again."

// What to tell the shopper. Anything unexpected counts as not confirmed.
export const addProblem = (error: unknown) =>
  (error as Error | undefined)?.message === NOT_ADDED ? NOT_ADDED : UNCONFIRMED

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Outcome = {
  cart?: HttpTypes.StoreCart
  saved?: number
  problem?: string
}

// Gives nothing when the answer was lost on the way, and false for a refusal.
async function send(input: Input) {
  try {
    const response = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      // Finish even when the visitor opens another page.
      keepalive: true,
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) return false
    return (await response.json()).cart as HttpTypes.StoreCart
  } catch {
    return undefined
  }
}

// The item may have been saved although no good answer came back, so look at
// the cart before saying anything. The item itself is never sent again.
async function checkCart(
  before: number,
  quantity: number,
  until: number
): Promise<Outcome> {
  for (;;) {
    const count = (await readCartCount())?.count
    if (count === before + quantity) return { saved: count }
    if (typeof count === "number" && count !== before)
      return { saved: count, problem: UNCONFIRMED }
    // The store can still be busy saving it: give it a moment.
    if (Date.now() >= until)
      return { problem: count === before ? NOT_ADDED : UNCONFIRMED }
    await pause(1500)
  }
}

async function addOnce(input: Input): Promise<Outcome> {
  setMarker()
  const before = state.saved ?? rendered
  const sent = Date.now()
  const cart = await send(input)
  if (cart) return { cart, saved: countItems(cart) }

  const refused = cart === false
  const outcome = await checkCart(
    before,
    input.quantity,
    refused ? 0 : Math.max(sent + 12000, Date.now() + 4000)
  )
  // The cart page explains a refusal too. Anything else is settled here.
  if (!refused || outcome.problem !== NOT_ADDED) clearMarker()
  return outcome
}

// The count shown in the header changes at once; it goes back if this fails.
// Gives null when the item was saved but the store's answer was lost.
export async function addToCart(
  input: Input
): Promise<HttpTypes.StoreCart | null> {
  update({ pending: state.pending + input.quantity })
  setMarker()

  // One at a time: two first items must not create two carts.
  const request = queue.then(() => addOnce(input))
  queue = request.catch(() => {})
  const { cart, saved, problem } = await request.catch(
    (): Outcome => ({ problem: UNCONFIRMED })
  )

  if (!problem) last = { variantId: input.variantId, at: Date.now() }
  update({
    pending: state.pending - input.quantity,
    ...(saved === undefined ? {} : { saved }),
  })
  if (problem) throw new Error(problem)
  return cart ?? null
}
