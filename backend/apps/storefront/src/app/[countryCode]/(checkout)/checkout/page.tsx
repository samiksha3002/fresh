import { getCheckoutConfig } from "@lib/data/checkout"
import SinglePageCheckout from "@modules/checkout/components/single-page"
import { retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import { cartEcommerceData } from "@lib/util/ecommerce"
import EcommerceEvent from "@modules/common/components/ecommerce-event"
import PaymentWrapper from "@modules/checkout/components/payment-wrapper/lazy"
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

  const cart = await retrieveCart()

  if (!cart) {
    return notFound()
  }

  const [customer, config] = await Promise.all([
    retrieveCustomer(),
    getCheckoutConfig(),
  ])
  if (config.mode === "pay_later") return <SinglePageCheckout cart={cart} customer={customer} countryCode={countryCode} />

  return (
    <div className="grid grid-cols-1 small:grid-cols-[1fr_416px] content-container gap-x-40 py-12">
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
  )
}
