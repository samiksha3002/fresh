import { variantLabel } from "@lib/util/product"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { checkoutRequest } from "@lib/data/checkout"
import { convertToLocale } from "@lib/util/money"
import { optimizedImage } from "@lib/util/image-loader"
import CartTotals from "@modules/common/components/cart-totals"
import type { HttpTypes } from "@medusajs/types"

export const dynamic = "force-dynamic"
export const metadata = { title: "Order received", robots: { index: false, follow: false } }
export default async function OrderReceived({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  const token = (await cookies()).get("_kovea_receipt")?.value
  if (!token) notFound()
  const response = await checkoutRequest("pay-later/receipt", { receipt_token: token })
  if (!response.ok) notFound()
  const { order } = await response.json() as { order: HttpTypes.StoreOrder }
  if (!order) notFound()
  const paid = order.payment_collections?.length && order.payment_collections.every(collection => collection.status === "completed")
  const address = order.shipping_address
  return <main className="mx-auto max-w-3xl px-5 py-12 sm:py-20">
    <p className="text-xs uppercase tracking-[.25em] text-[#96745c]">Kovea Touch</p>
    <h1 className="mt-4 text-3xl tracking-tight sm:text-4xl">Thank you! Your order has been received.</h1>
    <p className="mt-5 leading-7 text-[#766c63]">Our team will contact you shortly using your provided email or phone number to confirm your order and arrange payment.</p>
    <section className="mt-8 rounded-xl border border-[#e4ddd5] bg-[#faf8f5] p-6">
      <p className="text-lg font-medium">Order reference: KT-{order.display_id}</p>
      <p className="mt-2">{address?.first_name} {address?.last_name}</p>
      <p className="mt-3 font-medium">Payment status: {order.status === "canceled" ? "Order canceled" : paid ? "Payment recorded" : "Awaiting Payment"}</p>
      <p className="mt-2 text-sm text-[#766c63]">Order submission is not payment confirmation or dispatch confirmation.</p>
    </section>
    <h2 className="mt-9 text-xl">Order summary</h2>
    <ul className="mt-3 divide-y divide-[#e4ddd5]">{order.items?.map(item => <li key={item.id} className="flex gap-4 py-5">
      {item.thumbnail && <img alt={item.product_title || item.title} src={optimizedImage(item.thumbnail, 256)} className="h-20 w-16 rounded bg-[#f3eee7] object-contain" />}
      <div className="flex-1"><p>{item.product_title || item.title}</p><p className="mt-1 text-sm text-[#766c63]">{variantLabel(item.variant_title)}</p><p className="mt-2 text-sm">Qty {item.quantity} · {convertToLocale({ amount: item.unit_price, currency_code: order.currency_code })} each</p></div><p className="text-sm">{convertToLocale({ amount: item.total ?? 0, currency_code: order.currency_code })}</p>
    </li>)}</ul>
    {/* The receipt endpoint returns shipping_total, not shipping_subtotal. */}
    <CartTotals totals={{ ...order, shipping_subtotal: order.shipping_subtotal ?? order.shipping_total }} />
    <h2 className="mt-8 text-xl">Shipping address</h2>
    <p className="mt-3 whitespace-pre-line text-sm leading-6">{[address?.address_1, address?.address_2, address?.city, address?.province, address?.postal_code, address?.country_code?.toUpperCase()].filter(Boolean).join("\n")}</p>
    <div className="mt-9 flex flex-wrap gap-4"><a href={"/" + countryCode + "/store"} className="rounded-md bg-[#2b2724] px-6 py-3 text-sm text-white">Continue Shopping</a><a href={"/" + countryCode + "/contact"} className="rounded-md border border-[#cfc5bb] px-6 py-3 text-sm">Contact Us</a></div>
    <p className="mt-7 text-sm text-[#766c63]">koveatouchofficial@gmail.com · +91 93074 68847</p>
  </main>
}
