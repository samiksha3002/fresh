import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export async function generateMetadata({ params }: { params: Promise<{ countryCode: string }> }): Promise<Metadata> {
  const { countryCode } = await params
  const countries = await getRegionalCountries()
  if (!countries.includes(countryCode)) notFound()
  return {
    title: "How to Order | Kovea Touch",
    description: "A simple guide to shopping with Kovea Touch and placing a Pay Later order.",
    alternates: regionalAlternates({ countryCode, segments: ["how-to-order"] }, countries),
  }
}

export default function HowToOrderPage() {
  return <div className="content-container max-w-3xl py-12 md:py-16 text-[var(--kt-primary)]">
    <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--kt-accent)]">Shopping with Kovea Touch</p>
    <h1 className="mb-5 text-3xl font-semibold md:text-4xl">How to order</h1>
    <p className="mb-8 leading-7 text-[var(--kt-secondary)]">Shop in your regional storefront and place your order using Pay Later. No payment details are collected at checkout.</p>
    <ol className="list-decimal space-y-6 pl-5 text-sm leading-7 md:text-base">
      <li><h2 className="font-semibold">Choose your country and products</h2><p>Select the United States, United Kingdom or Australia to view regional prices. Choose the product and available size or option, then add it to your cart.</p></li>
      <li><h2 className="font-semibold">Review your cart</h2><p>Check your items and quantities. You can update quantities, remove items and apply a valid discount code before placing your order.</p></li>
      <li><h2 className="font-semibold">Complete checkout</h2><p>Enter your contact details and shipping address, including your phone number with its international country code. Choose an available delivery method and review shipping charges and the final total.</p></li>
      <li><h2 className="font-semibold">Place your Pay Later order</h2><p>Select Place Order. Your order is submitted for review with payment awaiting arrangement. Our team will contact you to confirm your order and arrange payment. Submission does not confirm payment or dispatch.</p></li>
      <li><h2 className="font-semibold">Keep your order details</h2><p>Keep your order number for future enquiries. If you need help or an update, <LocalizedClientLink href="/contact" className="font-semibold underline underline-offset-4">contact our team</LocalizedClientLink> with your order details.</p></li>
    </ol>
    <div className="mt-9 flex flex-wrap gap-5 text-sm font-semibold">
      <LocalizedClientLink href="/store" className="underline underline-offset-4">Browse products</LocalizedClientLink>
      <LocalizedClientLink href="/faq" className="underline underline-offset-4">Read the FAQ</LocalizedClientLink>
      <LocalizedClientLink href="/contact" className="underline underline-offset-4">Contact us</LocalizedClientLink>
    </div>
  </div>
}
