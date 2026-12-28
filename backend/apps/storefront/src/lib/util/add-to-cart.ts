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

// The count shown in the header changes at once; it goes back if this fails.
export async function addToCart(input: Input): Promise<HttpTypes.StoreCart> {
  update({ pending: state.pending + input.quantity })
  setMarker()

  // One at a time: two first items must not create two carts.
  const request = queue.then(async () => {
    setMarker()
    const response = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      // Finish even when the visitor opens another page.
      keepalive: true,
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error("Could not add this item")
    return (await response.json()).cart as HttpTypes.StoreCart
  })
  queue = request.catch(() => {})

  try {
    const cart = await request
    last = { variantId: input.variantId, at: Date.now() }
    update({
      pending: state.pending - input.quantity,
      saved: countItems(cart),
    })
    return cart
  } catch (error) {
    update({ pending: state.pending - input.quantity })
    throw error
  }
}
