"use client"

import { variantLabel } from "@lib/util/product"
import { useRef, useState } from "react"
import { HttpTypes } from "@medusajs/types"
import { deleteLineItem, retrieveCart, updateLineItem } from "@lib/data/cart"
import { cartEcommerceData, lineEcommerceData, trackEcommerce } from "@lib/util/ecommerce"
import { convertToLocale } from "@lib/util/money"
import styles from "./styles.module.css"

type Props = { cart: HttpTypes.StoreCart; disabled?: boolean; onCartChange: (cart: HttpTypes.StoreCart) => void; onBusyChange: (busy: boolean) => void }

// Presentation adapter for the same cart actions and quantity range used on the cart page.
export default function CheckoutCartEditor({ cart, disabled, onCartChange, onBusyChange }: Props) {
  const busy = useRef(false)
  const [updating, setUpdating] = useState<string | null>(null)
  const [error, setError] = useState("")
  async function edit(item: HttpTypes.StoreCartLineItem, quantity?: number) {
    if (busy.current || disabled) return
    busy.current = true
    setUpdating(item.id)
    onBusyChange(true)
    setError("")
    try {
      if (quantity === undefined) {
        await deleteLineItem(item.id)
        trackEcommerce("remove_from_cart", lineEcommerceData(cart.currency_code, item))
        const next = await retrieveCart()
        if (next) onCartChange(next)
      } else {
        const next = await updateLineItem({ lineId: item.id, quantity })
        const delta = quantity - item.quantity
        if (delta > 0 && next) trackEcommerce("add_to_cart", cartEcommerceData(next, item.variant_id || undefined, delta))
        if (delta < 0) trackEcommerce("remove_from_cart", lineEcommerceData(cart.currency_code, item, -delta))
        if (next) onCartChange(next)
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error))
    } finally {
      busy.current = false
      setUpdating(null)
      onBusyChange(false)
    }
  }
  return <div className={styles.editor}>
    <ul className={styles.items}>{cart.items?.map(item => <li key={item.id} className={styles.item} aria-busy={updating === item.id}>
      <div className={styles.image}>{item.thumbnail ? <img src={item.thumbnail} alt={item.product_title || item.title} /> : <svg viewBox="0 0 48 64" aria-hidden="true"><path d="M17 4h14v9H17zM15 13h18v5l4 7v33H11V25l4-7Z" /><path d="M16 32h16v18H16z" /></svg>}</div>
      <div className={styles.description}><p className={styles.title}>{item.product_title || item.title}</p><p>{variantLabel(item.variant_title || item.variant?.title) || "Standard"}</p><p>Qty {item.quantity} · {convertToLocale({ amount: item.unit_price, currency_code: cart.currency_code })} each</p>
        <div className={styles.controls}><label>Quantity<select aria-label={"Quantity for " + (item.product_title || item.title)} value={item.quantity} disabled={disabled || !!updating} onChange={event => void edit(item, Number(event.target.value))}>{Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button type="button" disabled={disabled || !!updating} onClick={() => void edit(item)} aria-label={"Remove " + (item.product_title || item.title)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" /></svg>Remove</button></div>
      </div>
      <strong className={styles.price}>{convertToLocale({ amount: item.total ?? item.unit_price * item.quantity, currency_code: cart.currency_code })}</strong>
    </li>)}</ul>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </div>
}
