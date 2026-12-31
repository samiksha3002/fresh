import EcommerceEvent from "@modules/common/components/ecommerce-event"
import { cartEcommerceData } from "@lib/util/ecommerce"
import { retrieveCart } from "@lib/data/cart"
import { ADDING_COOKIE, countItems, readAdding } from "@lib/util/adding-marker"
import { retrieveCustomer } from "@lib/data/customer"
import { CartRegionContent } from "@modules/layout/components/cart-region-guard"
import CartTemplate from "@modules/cart/templates"
import { Metadata } from "next"
import { cookies } from "next/headers"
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

  const adding = readAdding(
    (await cookies()).get(ADDING_COOKIE)?.value,
    countItems(cart)
  )

  return <CartRegionContent>{cart && <EcommerceEvent name="view_cart" data={cartEcommerceData(cart)} dedupeKey={cart.id} />}<CartTemplate cart={cart} customer={customer} adding={adding} /></CartRegionContent>
}
