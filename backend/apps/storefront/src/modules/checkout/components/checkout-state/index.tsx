"use client"

import { createContext, useContext, useState } from "react"

const CheckoutContext = createContext({
  ready: false, setReady: (_ready: boolean) => {},
  paymentBusy: false, setPaymentBusy: (_busy: boolean) => {},
  paymentProvider: "", setPaymentProvider: (_provider: string) => {},
})

export function CheckoutState({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [paymentProvider, setPaymentProvider] = useState("")
  return <CheckoutContext.Provider value={{ ready, setReady, paymentBusy, setPaymentBusy, paymentProvider, setPaymentProvider }}>{children}</CheckoutContext.Provider>
}

export const useCheckoutState = () => useContext(CheckoutContext)
