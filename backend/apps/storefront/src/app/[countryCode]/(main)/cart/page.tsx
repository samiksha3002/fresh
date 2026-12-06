import { synchronizeCheckoutCart } from "@lib/data/checkout"
import { isCheckoutCountry } from "@lib/util/checkout"
import { retrieveCustomer } from "@lib/data/customer"
import CartTemplate from "@modules/cart/templates"
import { Metadata } from "next"
import { notFound } from "next/navigation"

export const metadata: Metadata = {
  title: "Cart",
  description: "View your cart",
}

export default async function Cart({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  if (!isCheckoutCountry(countryCode)) return notFound()
  const cart = await synchronizeCheckoutCart(countryCode)

  const customer = await retrieveCustomer().catch(() => null)

  return <CartTemplate cart={cart} customer={customer} />
}
