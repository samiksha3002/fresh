"use client"

import { ComponentProps, ComponentType, useEffect, useRef, useState } from "react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useFirstInteraction } from "@lib/hooks/use-first-interaction"
import {
  readCartCount,
  setRenderedCount,
  setSavedCount,
  useCartActivity,
} from "@lib/util/add-to-cart"
import { useRouter } from "next/navigation"
import type CartDropdown from "./index"

type Props = ComponentProps<typeof CartDropdown>

const load = () => import("./index")

// The cart link works at once; its hover panel is fetched at the visitor's
// first interaction.
export default function LazyCartDropdown({ cart }: Props) {
  const [Dropdown, setDropdown] = useState<ComponentType<Props> | null>(null)
  const totalItems =
    cart?.items?.reduce((count, item) => count + item.quantity, 0) || 0
  const router = useRouter()
  const { pending, saved } = useCartActivity()
  const shownItems = (saved ?? totalItems) + pending

  // Update the rest of the page, and drop copies made before the item was added.
  useEffect(() => {
    if (saved !== null) router.refresh()
  }, [saved, router])

  // The page caught up, or changed the cart itself: show its number again. If
  // they differ, the page may have been rendered too early, so ask the store.
  const latest = useRef(cart)
  useEffect(() => {
    setRenderedCount(totalItems)
    const changed = latest.current !== cart
    latest.current = cart
    if (saved === null) return
    if (saved === totalItems) return setSavedCount(null)
    if (!changed && totalItems) return
    let active = true
    readCartCount().then((current) => {
      if (!active || !current) return
      if (current.count === totalItems) setSavedCount(null)
      else if (current.count !== saved) setSavedCount(current.count)
    })
    return () => {
      active = false
    }
  }, [cart, totalItems, saved])

  // Lets the panel notice an item that was added while it was downloading.
  const initialItems = useRef(totalItems)
  const show = () =>
    load()
      .then((module) => setDropdown(() => module.default))
      .catch(() => {})

  const hovering = useRef(false)

  useFirstInteraction(() => {
    load().catch(() => {})
  })
  useEffect(() => {
    if (totalItems !== initialItems.current) show()
  }, [totalItems])

  if (Dropdown)
    return <Dropdown cart={cart} shownItems={shownItems} initialItems={initialItems.current} openOnLoad={hovering.current} />

  return (
    <div
      className="h-full z-50"
      onPointerEnter={(event) => {
        // The panel is a mouse-only extra; a tap goes straight to the cart.
        if (event.pointerType !== "mouse") return
        hovering.current = true
        show()
      }}
      onPointerLeave={() => {
        hovering.current = false
      }}
    >
      <div className="relative h-full">
        <button type="button" className="h-full">
          <LocalizedClientLink
            className="hover:text-ui-fg-base"
            href="/cart"
            data-testid="nav-cart-link"
          >{`Cart (${shownItems})`}</LocalizedClientLink>
        </button>
      </div>
    </div>
  )
}
