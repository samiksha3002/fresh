"use client"

import { clearMarker, readCartCount } from "@lib/util/add-to-cart"
import { AddingState } from "@lib/util/adding-marker"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

// Shown on the cart page instead of "your cart is empty" while an item that was
// just chosen is still being saved, and when saving it failed.
export default function AddingToCart({
  state,
  count,
}: {
  state: Exclude<AddingState, null>
  count: number
}) {
  const router = useRouter()
  const [failed, setFailed] = useState(state === "failed")

  useEffect(() => {
    if (state === "failed") {
      setFailed(true)
      clearMarker()
      return
    }
    setFailed(false)
    let active = true
    let timer: ReturnType<typeof setTimeout>
    const started = Date.now()
    const check = async () => {
      const current = await readCartCount()
      if (!active) return
      if (current && current.count > count) {
        router.refresh()
        return
      }
      if ((current && current.adding !== "adding") || Date.now() - started > 32000) {
        clearMarker()
        setFailed(true)
        return
      }
      timer = setTimeout(check, 1000)
    }
    timer = setTimeout(check, 500)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [state, count, router])

  return failed ? (
    <p
      role="alert"
      className="my-6 border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      data-testid="adding-to-cart-failed"
    >
      We could not add your last item to the cart. Please go back to the product
      and try again.
    </p>
  ) : (
    <p
      role="status"
      className="my-6 border border-[#e4ddd5] bg-[#faf8f5] p-4 text-sm text-[#6f513b]"
      data-testid="adding-to-cart"
    >
      Adding your item to the cart…
    </p>
  )
}
