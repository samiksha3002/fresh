
import { Metadata } from "next"

import { retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import { getBaseURL } from "@lib/util/env"

import CartMismatchBanner from "@modules/layout/components/cart-mismatch-banner"
import WelcomePopup from "@modules/layout/components/welcome-popup"
import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"


export const metadata: Metadata = {
  metadataBase: new URL(getBaseURL()),
}

export default async function PageLayout(props: {
  children: React.ReactNode
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await props.params
  const customer = await retrieveCustomer()
  const cart = await retrieveCart()

  return (
    <>
      <Nav />

      {/* Welcome offer popup */}
      <WelcomePopup />

      {customer && cart && (
        <CartMismatchBanner customer={customer} cart={cart} />
      )}


      {props.children}

      <Footer countryCode={countryCode} />
    </>
  )
}
