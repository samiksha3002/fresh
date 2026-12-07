"use client"

import { HttpTypes } from "@medusajs/types"

export default function PaymentButton(_props: { cart?: HttpTypes.StoreCart; "data-testid"?: string }) {
  return <button type="button" disabled aria-disabled="true" className="w-full rounded-lg bg-stone-300 px-5 py-3 text-stone-600" data-testid="demo-order-disabled">Order submission disabled ? demonstration only</button>
}
