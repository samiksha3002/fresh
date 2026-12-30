
import { Metadata } from "next"

import { retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import { getBaseURL } from "@lib/util/env"

import CartMismatchBanner from "@modules/layout/components/cart-mismatch-banner"
import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"


export const metadata: Metadata = {
  metadataBase: new URL(getBaseURL()),
}

export default async function PageLayout(props: {
  children: React.ReactNode
  params: Promise<{ countryCode: string }>
}) {
  const [{ countryCode }, customer, cart] = await Promise.all([
    props.params,
    retrieveCustomer(),
    retrieveCart(),
  ])

  return (
    <>
      <Nav countryCode={countryCode} />
      {/* Welcome offers require a verified promotion and a working signup flow. */}

      {customer && cart && (
        <CartMismatchBanner customer={customer} cart={cart} />
      )}


      {props.children}

      <Footer countryCode={countryCode} />
    </>
  )
}
