"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { loadRelatedProducts, RelatedCursor } from "./actions"
import { HttpTypes } from "@medusajs/types"
import ProductPreview from "../product-preview"

export default function ContinuousRelatedProducts({ productId, countryCode, region, initialItems = [] }: { productId: string; countryCode: string; region: HttpTypes.StoreRegion; initialItems?: HttpTypes.StoreProduct[] }) {
  const [items, setItems] = useState<Awaited<ReturnType<typeof loadRelatedProducts>>["items"]>(initialItems)
  const [cursor, setCursor] = useState<RelatedCursor | null>({ phase: "category", page: 1 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const busy = useRef(false)
  const sentinel = useRef<HTMLDivElement>(null)
  const load = useCallback(async () => {
    if (busy.current || !cursor) return
    busy.current = true
    setLoading(true)
    setError(false)
    try {
      const page = await loadRelatedProducts(productId, countryCode, cursor)
      setItems(previous => {
        const seen = new Set(previous.map(item => item.id))
        return [...previous, ...page.items.filter(item => !seen.has(item.id) && !!seen.add(item.id))]
      })
      setCursor(page.cursor)
    } catch {
      setError(true)
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [productId, countryCode, cursor])
  useEffect(() => {
    const element = sentinel.current
    if (!element || !cursor || error) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void load()
    }, { rootMargin: "400px" })
    observer.observe(element)
    return () => observer.disconnect()
  }, [load, cursor, error])
  return <section aria-label="Related products" className="product-page-constraint py-12">
    <div className="mb-10 text-center">
      <h2 className="text-2xl-regular text-ui-fg-base">Related products</h2>
      <p className="mt-3 text-gray-600">You might also want to check out these products.</p>
    </div>
    <ul className="grid grid-cols-2 small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-8">
      {items.map(item => <li key={item.id} data-related-product-id={item.id} style={{ contentVisibility: "auto", containIntrinsicSize: "auto 450px" }}><ProductPreview product={item} region={region} /></li>)}
    </ul>
    <div ref={sentinel} className="mt-8 text-center" aria-live="polite" aria-busy={loading}>
      {loading ? <p>Loading products...</p> : cursor ? <button type="button" onClick={() => void load()} className="border border-zinc-400 px-5 py-3">{error ? "Retry loading products" : "Load more products"}</button> : <p>{items.length ? "You have reached the end of the catalog." : "No related products available."}</p>}
    </div>
  </section>
}
