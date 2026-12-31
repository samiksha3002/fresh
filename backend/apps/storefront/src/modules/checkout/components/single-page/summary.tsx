"use client"
import { variantLabel } from "@lib/util/product"
import type { ReactNode } from "react"
import { HttpTypes } from "@medusajs/types"
import { convertToLocale } from "@lib/util/money"
import { optimizedImage } from "@lib/util/image-loader"
import CartTotals from "@modules/common/components/cart-totals"

export default function SinglePageSummary({ cart, ready, children }: { cart: HttpTypes.StoreCart; ready: boolean; children?: ReactNode }) {
  return <div className="space-y-2 text-xs">
    {children || <ul className="divide-y divide-[#e4ddd5] lg:max-h-[180px] lg:overflow-y-auto">
      {cart.items?.map(item => <li key={item.id} className="flex gap-2.5 py-2">
        {item.thumbnail ? <img src={optimizedImage(item.thumbnail, 160)} alt={item.product_title || item.title} className="h-12 w-10 shrink-0 rounded bg-[#f3eee7] object-contain" /> : <div className="h-12 w-10 shrink-0 rounded bg-[#f3eee7]" />}
        <div className="min-w-0 flex-1"><p className="text-xs font-medium leading-4">{item.product_title || item.title}</p><p className="mt-0.5 text-[11px] leading-4 text-[#766c63]">{variantLabel(item.variant_title || item.variant?.title) || "Standard"}</p><p className="mt-1 text-[11px] leading-4">Qty {item.quantity} · {convertToLocale({ amount: item.unit_price, currency_code: cart.currency_code })} each</p></div>
        <span className="shrink-0 whitespace-nowrap text-xs">{convertToLocale({ amount: item.total ?? item.unit_price * item.quantity, currency_code: cart.currency_code })}</span>
      </li>)}
    </ul>}
    {!ready && <p className="text-[11px] leading-4 text-[#766c63]">Delivery and final totals will update after your address is complete.</p>}
    <div className="[&_.txt-medium]:text-xs [&_.txt-xlarge-plus]:text-base [&_.gap-y-2]:gap-y-1 [&_.border-b]:my-2 [&_[data-testid]]:shrink-0"><CartTotals totals={cart} shippingPending={!ready && !cart.shipping_methods?.length} /></div>
    <p className="text-[11px] leading-4 text-[#766c63]">All amounts in {cart.currency_code.toUpperCase()}.</p>
  </div>
}
