"use client"

import { synchronizeCartRegion } from "@lib/data/cart-region"
import type { CartRegionResult } from "@lib/data/cart-region"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"

export default function CartRegionGuard({
  countryCode,
  hasCart,
  children,
}: {
  countryCode: string
  hasCart: boolean
  children: React.ReactNode
}) {
  const router = useRouter()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    country: string
    value: CartRegionResult
  }>()
  const [refreshing, startTransition] = useTransition()

  useEffect(() => {
    if (!hasCart) return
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
  }, [countryCode, hasCart, attempt, router])

  if (!hasCart) return <>{children}</>

  const current = result?.country === countryCode ? result.value : undefined
  if (!current || refreshing) {
    return (
      <div
        className="content-container py-16"
        role="status"
        data-testid="cart-region-pending"
      >
        Updating your cart for this country...
      </div>
    )
  }
  if (current.status !== "ready") {
    return (
      <div
        className="content-container py-16"
        role="alert"
        data-testid="cart-region-error"
      >
        <h1 className="text-2xl mb-4">Your cart needs attention</h1>
        <p className="mb-4">{current.message}</p>
        <button
          className="underline mr-6"
          onClick={() => {
            setResult(undefined)
            setAttempt((value) => value + 1)
          }}
        >
          Try again
        </button>
        {current.previousCountry && (
          <a className="underline" href={`/${current.previousCountry}/cart`}>
            Return to your previous cart
          </a>
        )}
      </div>
    )
  }
  return <>{children}</>
}
