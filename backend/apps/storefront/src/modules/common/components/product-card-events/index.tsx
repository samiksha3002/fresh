"use client"

import { useEffect, useRef } from "react"
import {
  ANALYTICS_READY,
  EcommerceData,
  trackEcommerce,
  trackPageEcommerce,
} from "@lib/util/ecommerce"

// Observe the existing link without adding a wrapper or changing its navigation.
export default function ProductCardEvents({
  data,
}: {
  data: EcommerceData | null
}) {
  const marker = useRef<HTMLSpanElement>(null)
  const sent = useRef(new Set<string>())
  useEffect(() => {
    const link = marker.current?.closest("a")
    if (!link || !data) return
    let visible = false
    const key = JSON.stringify(data)
    const view = () => {
      if (
        visible &&
        !sent.current.has(key) &&
        trackPageEcommerce("view_item_list", data, key)
      )
        sent.current.add(key)
    }
    const select = () => {
      trackEcommerce("select_item", data)
    }
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              visible = entry?.isIntersecting === true
              view()
            },
            { threshold: 0.1 }
          )
    observer?.observe(link)
    link.addEventListener("click", select)
    window.addEventListener(ANALYTICS_READY, view)
    return () => {
      observer?.disconnect()
      link.removeEventListener("click", select)
      window.removeEventListener(ANALYTICS_READY, view)
    }
  }, [data])
  return <span hidden ref={marker} />
}
