"use client"
import { HttpTypes } from "@medusajs/types"
import { convertToLocale } from "@lib/util/money"
import CartTotals from "@modules/common/components/cart-totals"

export default function SinglePageSummary({ cart, ready }: { cart: HttpTypes.StoreCart; ready: boolean }) {
  return <div className="space-y-6">
    <ul className="divide-y divide-[#e4ddd5]">
      {cart.items?.map(item => <li key={item.id} className="flex gap-4 py-5">
        {item.thumbnail ? <img src={item.thumbnail} alt={item.product_title || item.title} className="h-20 w-16 rounded bg-[#f3eee7] object-contain" /> : <div className="h-20 w-16 rounded bg-[#f3eee7]" />}
        <div className="min-w-0 flex-1"><p className="font-medium">{item.product_title || item.title}</p><p className="mt-1 text-xs text-[#766c63]">{item.variant_title || item.variant?.title || "Standard"}</p><p className="mt-2 text-xs">Qty {item.quantity} · {convertToLocale({ amount: item.unit_price, currency_code: cart.currency_code })} each</p></div>
        <span className="text-sm">{convertToLocale({ amount: item.total ?? item.unit_price * item.quantity, currency_code: cart.currency_code })}</span>
      </li>)}
    </ul>
    {!ready && <p className="text-sm text-[#766c63]">Delivery and final totals will update after your address is complete.</p>}
    <CartTotals totals={cart} />
    <p className="text-xs text-[#766c63]">All amounts in {cart.currency_code.toUpperCase()}.</p>
  </div>
}
