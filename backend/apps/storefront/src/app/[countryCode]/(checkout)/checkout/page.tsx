import { Metadata } from "next"
import { notFound } from "next/navigation"
import { isCheckoutCountry } from "@lib/util/checkout"
import CheckoutDemo from "@modules/checkout/components/checkout-demo"

export const metadata: Metadata = { title: "Checkout demonstration", robots: { index: false, follow: false } }

export default async function Checkout({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  if (!isCheckoutCountry(countryCode)) return notFound()
  return <CheckoutDemo key={countryCode} countryCode={countryCode} />
}
