import { ReactNode } from "react"
import { HttpTypes } from "@medusajs/types"

export default function PaymentWrapper({ children }: { cart: HttpTypes.StoreCart; children: ReactNode }) {
  return <>{children}</>
}
