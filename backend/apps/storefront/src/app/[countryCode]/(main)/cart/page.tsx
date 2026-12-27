import EcommerceEvent from "@modules/common/components/ecommerce-event"
import { cartEcommerceData } from "@lib/util/ecommerce"
import { retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import CartTemplate from "@modules/cart/templates"
import { Metadata } from "next"
import { notFound } from "next/navigation"

export const metadata: Metadata = {
  title: "Cart",
  description: "View your cart",
}

export default async function Cart() {
  const [cart, customer] = await Promise.all([
    retrieveCart().catch((error) => {
      console.error(error)
      return notFound()
    }),
    retrieveCustomer(),
  ])

  return <>{cart && <EcommerceEvent name="view_cart" data={cartEcommerceData(cart)} dedupeKey={cart.id} />}<CartTemplate cart={cart} customer={customer} /></>
}
