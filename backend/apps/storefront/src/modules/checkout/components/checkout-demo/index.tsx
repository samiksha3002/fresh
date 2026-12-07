"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import CheckoutDelivery, { DemoDeliveryActions } from "../delivery"
import { CheckoutState } from "../checkout-state"
import PaymentButton from "../payment-button"
import CartTotals from "@modules/common/components/cart-totals"
import { CheckoutCountry, addressError } from "@lib/util/checkout"
import snapshot from "@lib/demo/snapshot.json"

export default function CheckoutDemo({ countryCode }: { countryCode: CheckoutCountry }) {
  const router = useRouter()
  const market = snapshot.markets[countryCode]
  const [shipping, setShipping] = useState(0)
  const cart = { email: "", shipping_address: undefined, billing_address: undefined, currency_code: market.currency }
  const actions = useMemo<DemoDeliveryActions>(() => ({
    async saveDelivery(input) {
      const error = addressError(input.shipping_address) ?? addressError(input.billing_address)
      if (error) throw new Error(error)
      setShipping(0)
      return { shipping_options: snapshot.markets[countryCode].shipping, cart: null }
    },
    async selectShipping(id) {
      const option = snapshot.markets[countryCode].shipping.find(option => option.id === id)
      if (!option) throw new Error("Choose a demonstration shipping method.")
      setShipping(option.amount)
    },
    async changeCountry(country) { router.push(`/${country}/checkout`) },
  }), [countryCode, router])

  return <CheckoutState>
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
      <aside className="mb-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="status">
        <strong>Client demonstration ? no purchasing.</strong> Use fictional details only. Form entries stay in this browser component and are discarded when you leave. No orders, payments or cart updates are sent. Stripe and PayPal are disabled.
      </aside>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <div className="space-y-10">
          <CheckoutDelivery cart={cart} customer={null} countryCode={countryCode} demoActions={actions} />
          <section className="space-y-4 border-t border-stone-200 pt-8" aria-labelledby="demo-payment-heading">
            <h2 id="demo-payment-heading" className="text-2xl font-medium text-stone-900">Payment</h2>
            <p className="text-sm text-stone-600">Payment methods are unavailable in this read-only preview. No card details are collected.</p>
            <PaymentButton />
          </section>
        </div>
        <aside className="self-start rounded-xl border border-stone-200 bg-stone-50 p-5 lg:sticky lg:top-8">
          <h2 className="mb-5 text-2xl font-medium">Order Summary</h2>
          <div className="mb-5 flex gap-4">
            {market.product.image && <img src={market.product.image} alt="" className="h-20 w-20 object-contain" />}
            <div><p className="text-sm font-medium">{market.product.title}</p><p className="mt-2 text-sm text-stone-500">Quantity: 1 ? sample basket</p></div>
          </div>
          <CartTotals totals={{ currency_code: market.currency, item_subtotal: market.product.unit_price, shipping_subtotal: shipping, tax_total: 0, total: market.product.unit_price + shipping }} />
          <p className="mt-4 text-xs leading-5 text-stone-500">Read-only price and shipping snapshot: {snapshot.captured_at.slice(0, 10)}. Tax is illustrative (zero), not a live quotation. Refreshing resets the demonstration.</p>
        </aside>
      </div>
    </div>
  </CheckoutState>
}
