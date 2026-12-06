import { listCartPaymentMethods } from "@lib/data/payment"
import { HttpTypes } from "@medusajs/types"
import CheckoutDelivery from "@modules/checkout/components/delivery"
import Payment from "@modules/checkout/components/payment"
import Review from "@modules/checkout/components/review"

export default async function CheckoutForm({ cart, customer, countryCode }: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
  countryCode: string
}) {
  if (!cart) return null
  const methods = await listCartPaymentMethods(cart.region_id!)
  return <div className="space-y-10">
    <CheckoutDelivery key={countryCode} cart={cart} customer={customer} countryCode={countryCode} />
    <Payment cart={cart} availablePaymentMethods={methods || []} />
    <Review cart={cart} />
  </div>
}
