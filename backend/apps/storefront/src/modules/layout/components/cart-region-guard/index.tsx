"use client"

import { synchronizeCartRegion } from "@lib/data/cart-region"
import type { CartRegionResult } from "@lib/data/cart-region"
import { usePathname, useRouter } from "next/navigation"
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useTransition,
} from "react"

type CartRegion = {
  status: "ready" | "pending" | "error"
  message?: string
  previousCountry?: string
  retry?: () => void
}

const CartRegionContext = createContext<CartRegion>({ status: "ready" })

/** Whether the cart's prices belong to the country being visited. */
export const useCartRegion = () => useContext(CartRegionContext)

function CartRegionActions({ retry, previousCountry }: CartRegion) {
  return (
    <>
      <button type="button" className="underline mr-6" onClick={retry}>
        Try again
      </button>
      {previousCountry && (
        <a className="underline" href={`/${previousCountry}/cart`}>
          Return to your previous cart
        </a>
      )}
    </>
  )
}

/**
 * Moves the cart to the country being visited. The page stays visible: its own
 * prices follow the address. Only what shows the cart itself waits, through
 * CartRegionContent and useCartRegion.
 *
 * "mismatch": the cart has items priced for another country.
 * "unknown": there should be a cart, but it could not be read.
 */
export default function CartRegionGuard({
  countryCode,
  cart,
  children,
}: {
  countryCode: string
  cart: "ready" | "mismatch" | "unknown"
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    country: string
    value: CartRegionResult
  }>()
  const [refreshing, startTransition] = useTransition()
  const needsUpdate = cart !== "ready"

  useEffect(() => {
    if (!needsUpdate) return
    let active = true
    synchronizeCartRegion(countryCode)
      .then((value) => {
        if (!active) return
        if (value.status === "ready") {
          startTransition(() => {
            setResult({ country: countryCode, value })
            router.refresh()
          })
        } else {
          setResult({ country: countryCode, value })
        }
      })
      .catch(() => {
        if (active)
          setResult({
            country: countryCode,
            value: {
              status: "error",
              message:
                "We couldn't update your cart for this country. Please try again.",
            },
          })
      })
    return () => {
      active = false
    }
  }, [countryCode, needsUpdate, attempt, router])

  const current = result?.country === countryCode ? result.value : undefined
  let region: CartRegion = { status: "ready" }
  if (needsUpdate && (!current || refreshing)) region = { status: "pending" }
  else if (
    needsUpdate &&
    current &&
    current.status !== "ready" &&
    current.status !== "missing"
  )
    region = {
      status: "error",
      message: current.message,
      previousCountry: current.previousCountry,
      retry: () => {
        setResult(undefined)
        setAttempt((value) => value + 1)
      },
    }

  // The cart and checkout pages explain the problem in place of the cart.
  const showNotice =
    region.status === "error" &&
    cart === "mismatch" &&
    !/^\/[^/]+\/(?:cart|checkout)(?:\/|$)/.test(pathname)

  return (
    <CartRegionContext.Provider value={region}>
      {showNotice && (
        <div
          className="bg-[#f2ece5] px-6 py-3 text-center text-sm text-[#2b2724]"
          role="alert"
          data-testid="cart-region-notice"
        >
          <p className="mb-1">{region.message}</p>
          <CartRegionActions {...region} />
        </div>
      )}
      {children}
    </CartRegionContext.Provider>
  )
}

/** Holds back cart contents until their prices belong to this country. */
export function CartRegionContent({ children }: { children: React.ReactNode }) {
  const region = useCartRegion()

  if (region.status === "pending") {
    return (
      <div
        className="content-container min-h-[50vh] py-16"
        role="status"
        data-testid="cart-region-pending"
      >
        Updating your cart for this country...
      </div>
    )
  }
  if (region.status === "error") {
    return (
      <div
        className="content-container min-h-[50vh] py-16"
        role="alert"
        data-testid="cart-region-error"
      >
        <h1 className="text-2xl mb-4">Your cart needs attention</h1>
        <p className="mb-4">{region.message}</p>
        <CartRegionActions {...region} />
      </div>
    )
  }
  return <>{children}</>
}
