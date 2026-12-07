"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { usePathname, useRouter } from "next/navigation"
import { HttpTypes } from "@medusajs/types"
import { saveCheckoutDelivery, selectCheckoutShipping } from "@lib/data/checkout"
import { updateRegion } from "@lib/data/cart"
import { addressError, CHECKOUT_COUNTRIES, CheckoutAddress, CheckoutCountry, isCheckoutCountry } from "@lib/util/checkout"
import { getStates, normalizeProvince, provinceValue } from "@lib/util/country-states"
import { convertToLocale } from "@lib/util/money"
import compareAddresses from "@lib/util/compare-addresses"
import { useCheckoutState } from "../checkout-state"

const inputClass = "mt-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-base text-stone-900 outline-none focus:border-stone-600 focus:ring-1 focus:ring-stone-600 disabled:bg-stone-100"

function initialAddress(address: HttpTypes.StoreCartAddress | null | undefined, country: string): CheckoutAddress {
  return {
    first_name: address?.first_name || "", last_name: address?.last_name || "",
    address_1: address?.address_1 || "", address_2: address?.address_2 || "",
    city: address?.city || "", country_code: country,
    province: normalizeProvince(country, address?.province), postal_code: address?.postal_code || "", phone: address?.phone || "",
  }
}

function AddressFields({ value, onChange, prefix, onCountryChange }: {
  value: CheckoutAddress
  onChange: (address: CheckoutAddress) => void
  prefix: string
  onCountryChange?: (country: CheckoutCountry) => void
}) {
  const field = (name: keyof CheckoutAddress, label: string, required = true, autoComplete?: string) => (
    <label className="block text-sm text-stone-700" key={name}>
      {label}{!required && " (optional)"}
      <input className={inputClass} name={`${prefix}.${name}`} value={value[name]} required={required}
        autoComplete={autoComplete ? `${prefix === "billing" ? "billing" : "shipping"} ${autoComplete}` : undefined}
        onChange={event => onChange({ ...value, [name]: event.target.value })} />
    </label>
  )
  const country = isCheckoutCountry(value.country_code) ? value.country_code : "us"
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <label className="text-sm text-stone-700 sm:col-span-2">Country / region
      <select className={inputClass} name={`${prefix}.country_code`} value={country} autoComplete="country" onChange={event => {
        const next = event.target.value as CheckoutCountry
        if (onCountryChange) onCountryChange(next)
        else onChange({ ...value, country_code: next, province: "", postal_code: "" })
      }}>
        {Object.entries(CHECKOUT_COUNTRIES).map(([code, entry]) => <option key={code} value={code}>{entry.name}</option>)}
      </select>
    </label>
    {field("first_name", "First name", true, "given-name")}
    {field("last_name", "Last name", true, "family-name")}
    <div className="sm:col-span-2">{field("address_1", "Street address", true, "address-line1")}</div>
    <div className="sm:col-span-2">{field("address_2", "Apartment, suite or unit", false, "address-line2")}</div>
    {field("city", "City", true, "address-level2")}
    <label className="text-sm text-stone-700">{country === "gb" ? "Region (optional)" : "State / territory"}
      <select className={inputClass} name={`${prefix}.province`} autoComplete="address-level1" value={value.province} required={country !== "gb"}
        onChange={event => onChange({ ...value, province: event.target.value })}>
        <option value="">Select {country === "gb" ? "region" : "state / territory"}</option>
        {(getStates(country) || []).map(state => <option key={state.code} value={provinceValue(country, state)}>{state.name}</option>)}
      </select>
    </label>
    {field("postal_code", CHECKOUT_COUNTRIES[country].postalLabel, true, "postal-code")}
    {field("phone", "Phone", false, "tel")}
  </div>
}

type DeliveryCart = Pick<HttpTypes.StoreCart, "email" | "shipping_address" | "billing_address" | "currency_code">
export type DemoDeliveryActions = {
  saveDelivery: (input: Parameters<typeof saveCheckoutDelivery>[0]) => Promise<{
    shipping_options: Pick<HttpTypes.StoreCartShippingOption, "id" | "name" | "amount">[]
    cart: { shipping_methods?: { shipping_option_id?: string }[] } | null
  }>
  selectShipping: (id: string) => Promise<unknown>
  changeCountry: (country: CheckoutCountry) => Promise<unknown>
}

export default function CheckoutDelivery({ cart, customer, countryCode, demoActions }: {
  cart: DeliveryCart
  customer: HttpTypes.StoreCustomer | null
  countryCode: string
  demoActions?: DemoDeliveryActions
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { setReady } = useCheckoutState()
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  const [email, setEmail] = useState(cart.email || customer?.email || "")
  const [address, setAddress] = useState(() => initialAddress(cart.shipping_address, countryCode))
  const [billing, setBilling] = useState(() => initialAddress(cart.billing_address, cart.billing_address?.country_code || countryCode))
  const [sameBilling, setSameBilling] = useState(() => !cart.billing_address || !cart.shipping_address || compareAddresses(cart.shipping_address, cart.billing_address))
  const [options, setOptions] = useState<Pick<HttpTypes.StoreCartShippingOption, "id" | "name" | "amount">[]>([])
  const [selected, setSelected] = useState("")
  const [savedKey, setSavedKey] = useState("")
  const [busy, setBusy] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const sequence = useRef(0)
  const initialKey = useRef(JSON.stringify({ email: cart.email || "", shipping_address: initialAddress(cart.shipping_address, countryCode), billing_address: initialAddress(cart.billing_address || cart.shipping_address, countryCode) }))
  const payload = { email: email.trim(), shipping_address: address, billing_address: sameBilling ? address : billing }
  const key = JSON.stringify(payload)
  const valid = !addressError(address) && !addressError(payload.billing_address) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const waiting = busy || pending

  useEffect(() => { setReady(Boolean(selected && savedKey === key && valid && !busy && !pending)) }, [selected, savedKey, key, valid, busy, pending, setReady])

  useEffect(() => {
    const current = ++sequence.current
    setReady(false)
    setOptions([])
    setSelected("")
    if (!valid) return
    const timer = setTimeout(async () => {
      setBusy(true)
      setError("")
      try {
        const result = await (demoActions?.saveDelivery ?? saveCheckoutDelivery)(JSON.parse(key))
        if (current !== sequence.current) return
        setOptions([...result.shipping_options].sort((a, b) => (a.amount ?? Infinity) - (b.amount ?? Infinity)))
        setSavedKey(key)
        // A returning shopper can retain a method only for the identical saved address.
        const existing = result.cart?.shipping_methods?.at(-1)?.shipping_option_id
        if (key === initialKey.current && existing && result.shipping_options.some(option => option.id === existing)) {
          setSelected(existing)
        }
        if (!demoActions) startTransition(() => router.refresh())
      } catch {
        if (current === sequence.current) setError("We couldn't save this address or load shipping methods. Please check your address and try again.")
      } finally { setBusy(false) }
    }, 700)
    return () => clearTimeout(timer)
  }, [key, valid, router, setReady, attempt, demoActions])

  const editAddress = (next: CheckoutAddress) => { setReady(false); setAddress(next) }
  const changeCountry = async (country: CheckoutCountry) => {
    setReady(false)
    setBusy(true)
    setError("")
    try { await (demoActions ? demoActions.changeCountry(country) : updateRegion(country, pathname)) }
    catch { setError("We couldn't change your country. Your cart items are still saved. Please try again."); setBusy(false) }
  }
  const choose = async (id: string) => {
    setReady(false)
    setBusy(true)
    setError("")
    try {
      await (demoActions?.selectShipping ?? selectCheckoutShipping)(id)
      setSelected(id)
      if (!demoActions) startTransition(() => router.refresh())
    } catch { setSelected(""); setError("This method could not be selected. Please try again.") }
    finally { setBusy(false) }
  }

  return <div className="space-y-8">
    <form onSubmit={event => event.preventDefault()}>
      <fieldset disabled={!hydrated || waiting} className="space-y-8">
        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="mb-4 text-2xl font-medium text-stone-900">Contact</h2>
          <label className="block text-sm text-stone-700">Email address
            <input className={inputClass} type="email" autoComplete="email" name="email" value={email} required
              onChange={event => { setReady(false); setEmail(event.target.value) }} />
          </label>
        </section>
        <section aria-labelledby="delivery-heading">
          <h2 id="delivery-heading" className="mb-4 text-2xl font-medium text-stone-900">Delivery</h2>
          <AddressFields value={address} onChange={editAddress} prefix="shipping" onCountryChange={changeCountry} />
          {!!address.postal_code && addressError(address)?.includes("valid") && <p className="mt-2 text-sm text-red-700" role="status">{addressError(address)}</p>}
          <label className="mt-5 flex items-center gap-2 text-sm"><input type="checkbox" checked={sameBilling} onChange={event => { setReady(false); setSameBilling(event.target.checked) }} /> Use delivery address for billing</label>
          {!sameBilling && <div className="mt-5"><h3 className="mb-3 font-medium">Billing address</h3><AddressFields value={billing} onChange={next => { setReady(false); setBilling(next) }} prefix="billing" /></div>}
        </section>
      </fieldset>
    </form>
    <section aria-labelledby="shipping-heading" aria-busy={waiting}>
      <h2 id="shipping-heading" className="mb-4 text-2xl font-medium text-stone-900">Shipping Method</h2>
      {!valid && <p className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">Enter a complete delivery address and valid postal code to see shipping methods.</p>}
      {valid && waiting && <p role="status" className="text-sm text-stone-600">Updating your cart and shipping methods…</p>}
      {valid && !waiting && savedKey === key && !options.length && !error && <p className="text-sm text-stone-600">No shipping methods are configured for this address. Please contact Kovea Touch.</p>}
      <fieldset disabled={waiting || savedKey !== key} className="space-y-3" aria-label="Shipping methods">
        {options.map(option => <label key={option.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-4 ${selected === option.id ? "border-stone-800 bg-stone-50" : "border-stone-200"}`}>
          <input type="radio" name="shipping-method" value={option.id} checked={selected === option.id} disabled={typeof option.amount !== "number"} onChange={() => choose(option.id)} />
          <span className="flex-1 text-sm">{option.name}</span>
          <span className="text-sm font-medium">{typeof option.amount === "number" ? convertToLocale({ amount: option.amount, currency_code: cart.currency_code }) : "Price unavailable"}</span>
        </label>)}
      </fieldset>
      {!!error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {!!error && <button type="button" disabled={waiting} className="mt-3 text-sm underline" onClick={() => { setAttempt(value => value + 1) }}>Refresh checkout</button>}
    </section>
  </div>
}
