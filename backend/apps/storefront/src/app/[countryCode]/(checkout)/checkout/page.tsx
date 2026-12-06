import { synchronizeCheckoutCart } from "@lib/data/checkout"
import { isCheckoutCountry } from "@lib/util/checkout"
import { CheckoutState } from "@modules/checkout/components/checkout-state"
import { retrieveCustomer } from "@lib/data/customer"
import { cartEcommerceData } from "@lib/util/ecommerce"
import EcommerceEvent from "@modules/common/components/ecommerce-event"
import PaymentWrapper from "@modules/checkout/components/payment-wrapper"
import CheckoutForm from "@modules/checkout/templates/checkout-form"
import CheckoutSummary from "@modules/checkout/templates/checkout-summary"
import { Metadata } from "next"
import { notFound } from "next/navigation"

export const metadata: Metadata = {
  title: "Checkout",
}

export default async function Checkout(props: {
  params: Promise<{
    countryCode: string
  }>
}) {
  const params = await props.params
  const { countryCode } = params

  if (!isCheckoutCountry(countryCode)) return notFound()
  const cart = await synchronizeCheckoutCart(countryCode)

  if (!cart) {
    return notFound()
  }

  const customer = await retrieveCustomer().catch(() => null)

  return (
    <CheckoutState>
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-10 px-4 py-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16 lg:py-12">
      <EcommerceEvent
        name="begin_checkout"
        data={cartEcommerceData(cart)}
        dedupeKey={cart.id}
      />
      <PaymentWrapper cart={cart}>
        <CheckoutForm
          cart={cart}
          customer={customer}
          countryCode={countryCode}
        />
      </PaymentWrapper>

      <CheckoutSummary cart={cart} />
    </div>
    </CheckoutState>
  )
}
