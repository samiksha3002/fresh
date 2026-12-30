"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { HttpTypes } from "@medusajs/types"
import { useRouter } from "next/navigation"
import { synchronizeCartRegion } from "@lib/data/cart-region"
import { convertToLocale } from "@lib/util/money"
import SinglePageSummary from "./summary"
import CheckoutCartEditor from "@modules/cart/components/checkout-cart-editor"
import styles from "./styles.module.css"
import { addressErrors, provinceCodes, type CheckoutAddress } from "./validation"

type Option = { id: string; name: string; amount: number }
type Quote = { cart: HttpTypes.StoreCart; options: Option[]; quote_id: string }
export default function SinglePageCheckout({ cart: initial, customer, countryCode }: {
  cart: HttpTypes.StoreCart; customer: HttpTypes.StoreCustomer | null; countryCode: string
}) {
  const router = useRouter()
  const saved = initial.shipping_address || customer?.addresses?.find(address => address.is_default_shipping)
  const [address, setAddress] = useState<CheckoutAddress>({
    full_name: [saved?.first_name || customer?.first_name, saved?.last_name || customer?.last_name].filter(Boolean).join(" "),
    email: initial.email || customer?.email || "", phone: saved?.phone || customer?.phone || "",
    address_1: saved?.address_1 || "", address_2: saved?.address_2 || "", city: saved?.city || "",
    province: saved?.province || "", postal_code: saved?.postal_code || "", country_code: countryCode,
  })
  const [cart, setCart] = useState(initial)
  const [options, setOptions] = useState<Option[]>([])
  const [method, setMethod] = useState("")
  const [notes, setNotes] = useState(String(initial.metadata?.customer_notes || ""))
  const [quoteId, setQuoteId] = useState("")
  const [loading, setLoading] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [marketReady, setMarketReady] = useState(false)
  const [error, setError] = useState("")
  const [touched, setTouched] = useState<Partial<Record<keyof CheckoutAddress, boolean>>>({})
  const [refresh, setRefresh] = useState(0)
  const [promo, setPromo] = useState("")
  const [codes, setCodes] = useState<string[]>((initial.promotions || []).map(promotion => promotion.code).filter((code): code is string => !!code))
  const submitting = useRef(false)
  const revision = useRef(0)
  const errors = addressErrors(address)
  const valid = Object.keys(errors).length === 0
  useEffect(() => {
    let active = true
    synchronizeCartRegion(countryCode).then(result => {
      if (!active) return
      if (result.status === "ready") setMarketReady(true)
      else setError(result.message)
    }).catch(() => { if (active) setError("Your regional cart could not be checked. Please reload checkout.") })
    return () => { active = false }
  }, [countryCode])

  useEffect(() => {
    setQuoteId("")
    const generation = ++revision.current
    if (!valid || !marketReady || placing) { setLoading(false); return }
    setLoading(true)
    let active = true
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/checkout/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address, notes, ...(method ? { shipping_option_id: method } : {}), promo_codes: codes }) })
        const result = await response.json()
        if (!active || revision.current !== generation) return
        if (!response.ok) throw new Error(result.message)
        const quote = result as Quote
        setCart(quote.cart); setOptions(quote.options); setQuoteId(quote.quote_id); setError("")
      } catch (cause) {
        if (active && revision.current === generation) setError((cause as Error).message || "Delivery could not be calculated. Please retry.")
      } finally { if (active && revision.current === generation) setLoading(false) }
    }, 650)
    return () => { active = false; clearTimeout(timer) }
  }, [address, notes, method, codes, refresh, marketReady, valid])

  async function countryChanged(country: string) {
    setMarketReady(false); setQuoteId(""); setError("")
    const result = await synchronizeCartRegion(country).catch(() => ({ status: "error" as const, message: "Could not switch country. Your information is saved." }))
    if (result.status !== "ready") { setError(result.message); setMarketReady(true); return }
    setAddress(value => ({ ...value, country_code: country })); setMethod("")
    router.replace("/" + country + "/checkout")
    setMarketReady(true)
  }
  async function placeOrder(event: FormEvent) {
    event.preventDefault()
    setTouched(Object.fromEntries(Object.keys(address).map(key => [key, true])))
    if (!valid || !quoteId || loading || submitting.current) return
    submitting.current = true; setPlacing(true); setError("")
    try {
      const response = await fetch("/api/checkout/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quote_id: quoteId }) })
      const result = await response.json()
      if (!response.ok || !result.received) throw new Error(result.message || "Order creation could not be confirmed. Retry Place Order.")
      router.push("/" + address.country_code + "/checkout/received"); router.refresh()
    } catch (cause) { setError((cause as Error).message) }
    finally { submitting.current = false; setPlacing(false) }
  }
  const field = (key: keyof CheckoutAddress, label: string, autoComplete: string, type = "text", maxLength = 150) => <label className="block min-w-0 text-xs leading-4">
    {label}<input name={key} value={address[key]} onChange={event => { setQuoteId(""); setAddress(value => ({ ...value, [key]: event.target.value })); setError("") }} onBlur={() => setTouched(value => ({ ...value, [key]: true }))} autoComplete={autoComplete} type={type} required={key !== "address_2"} maxLength={maxLength} aria-invalid={!!(touched[key] && errors[key])} aria-describedby={errors[key] ? key + "-error" : undefined} className="mt-1 h-11 w-full rounded-md border border-[#cfc5bb] bg-white px-2.5 py-2 text-base outline-none focus:border-[#765d49] focus:ring-1 focus:ring-[#765d49] sm:h-9 sm:py-1.5 sm:text-[13px]" />
    {touched[key] && errors[key] && <span id={key + "-error"} className="mt-1 block text-xs text-red-700">{errors[key]}</span>}
  </label>
  return <form onSubmit={placeOrder} className={styles.checkout} aria-label="Single page checkout">
    <header className="mb-2 grid gap-x-3 gap-y-1 sm:grid-cols-[auto_1fr] sm:items-baseline"><p className="text-[10px] uppercase tracking-[.25em] text-[#96745c]">Kovea Touch</p><h1 className="text-xl leading-tight tracking-tight sm:text-2xl">A thoughtful start to your routine</h1><p className="text-xs leading-5 text-[#766c63] sm:col-span-2">Complete your order below. Payment will be arranged personally with our team.</p></header>
    <div className={styles.columns}>
      <aside className={styles.orderPanel}>
        <h2 className="mb-1 hidden text-sm font-medium lg:block">Your order</h2>
        <div className="hidden lg:block"><SinglePageSummary cart={cart} ready={!!quoteId}><CheckoutCartEditor cart={cart} disabled={placing || loading} onBusyChange={busy => { setLoading(busy); if (busy) setQuoteId("") }} onCartChange={next => { setCart(next); setQuoteId(""); setRefresh(value => value + 1) }} /></SinglePageSummary></div>
        <details className="lg:hidden"><summary className="flex min-h-10 cursor-pointer items-center justify-between gap-2 text-sm font-medium"><span>View order summary ▾</span><span>{convertToLocale({ amount: cart.total ?? 0, currency_code: cart.currency_code })} {cart.currency_code.toUpperCase()}</span></summary><SinglePageSummary cart={cart} ready={!!quoteId}><CheckoutCartEditor cart={cart} disabled={placing || loading} onBusyChange={busy => { setLoading(busy); if (busy) setQuoteId("") }} onCartChange={next => { setCart(next); setQuoteId(""); setRefresh(value => value + 1) }} /></SinglePageSummary></details>
        <div className="mt-3 flex gap-2"><input aria-label="Discount code" value={promo} onChange={event => setPromo(event.target.value)} placeholder="Discount code" maxLength={100} disabled={placing} className="h-10 min-w-0 flex-1 rounded-md border border-[#cfc5bb] px-2.5 py-1.5 text-base sm:h-9 sm:text-[13px]" /><button type="button" disabled={placing || loading || !promo.trim()} onClick={() => { setQuoteId(""); setCodes(value => Array.from(new Set([...value, promo.trim()]))); setPromo("") }} className="rounded-md border border-[#cfc5bb] px-3 py-1.5 text-xs">Apply</button></div>
        {!!codes.length && <p className="mt-2 text-xs">Codes: {codes.join(", ")} <button type="button" disabled={placing} className="underline" onClick={() => { setQuoteId(""); setCodes([]) }}>Remove codes</button></p>}
        <div className={styles.orderHelp}>
        <p role="status" aria-live="polite" className="mt-1 text-[11px] leading-4 text-[#766c63]">{placing ? "Please keep this page open. Retrying a request will recover the same order." : "Questions? koveatouchofficial@gmail.com · +91 93074 68847"}</p>
        <a href={"/" + address.country_code + "/cart"} className="mt-2 inline-block text-xs underline underline-offset-4">Return to cart</a>
        </div>
      </aside>
      <div className={styles.formPanel}>
      <fieldset disabled={placing} className="min-w-0 space-y-2.5">
        <section className="rounded-lg border border-[#e4ddd5] bg-white p-3 sm:p-2.5"><h2 className="mb-2 text-sm font-medium sm:mb-1.5">Contact information</h2><div className="grid items-end gap-x-3 gap-y-2 sm:grid-cols-2 xl:grid-cols-[.85fr_1fr_1.3fr]">{field("full_name", "Full name", "name", "text", 100)}{field("email", "Email address", "email", "email", 254)}{field("phone", "Phone / WhatsApp (with international country code)", "tel", "tel", 16)}<p className="text-[11px] leading-4 text-[#766c63] sm:col-span-2 xl:col-span-3">For example +14155552671. We use these details to confirm your order and arrange payment.</p></div></section>
        <section className="rounded-lg border border-[#e4ddd5] bg-white p-3 sm:p-2.5"><h2 className="mb-2 text-sm font-medium sm:mb-1.5">Shipping address</h2><div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
          {field("address_1", "Address line 1", "shipping address-line1")}{field("address_2", "Address line 2 (optional)", "shipping address-line2")}
          <div className="grid grid-cols-2 gap-3">{field("city", "City", "shipping address-level2", "text", 100)}{provinceCodes[address.country_code] ? <label className="block min-w-0 text-xs leading-4">State / province<select aria-label="State / province" name="province" autoComplete="shipping address-level1" value={address.province.toUpperCase()} onChange={event => { setQuoteId(""); setAddress(value => ({ ...value, province: event.target.value })) }} required className="mt-1 h-11 w-full min-w-0 rounded-md border border-[#cfc5bb] bg-white px-2 py-1.5 text-base sm:h-9 sm:text-[13px]"><option value="">Select state / province</option>{provinceCodes[address.country_code].map(code => <option key={code} value={code}>{code}</option>)}</select></label> : field("province", "State / province", "shipping address-level1", "text", 100)}</div>
          <div className="grid grid-cols-2 gap-3">{field("postal_code", "ZIP / postal code", "shipping postal-code", "text", 20)}<label className="block min-w-0 text-xs leading-4">Country<select aria-label="Country" name="country_code" value={address.country_code} onChange={event => void countryChanged(event.target.value)} autoComplete="shipping country" disabled={!marketReady || placing} className="mt-1 h-11 w-full min-w-0 rounded-md border border-[#cfc5bb] bg-white px-2 py-1.5 text-base sm:h-9 sm:text-[13px]"><option value="us">United States</option><option value="gb">United Kingdom</option><option value="au">Australia</option></select></label></div>
          <p className="text-[11px] leading-4 text-[#766c63] sm:col-span-2">Billing address is the same as shipping. Changing country rechecks regional prices and product eligibility.</p>
        </div></section>
        <div className={styles.completionSections}>
          <section className="rounded-lg border border-[#e4ddd5] bg-white p-3 sm:p-2.5" aria-busy={loading}><h2 className="mb-2 text-sm font-medium sm:mb-1.5">Delivery method</h2>
            {!valid && <p className="text-sm text-[#766c63]">Complete your contact and shipping address to calculate available delivery methods.</p>}
            {loading && <p role="status" className="text-sm">Calculating delivery and totals…</p>}
            {!loading && options.map(option => <label key={option.id} className="mt-1.5 flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-[#d8c9be] px-2 py-1.5 text-xs leading-4 sm:mt-1 sm:min-h-9"><input type="radio" name="delivery" value={option.id} checked={(method || options[0]?.id) === option.id} onChange={() => { setQuoteId(""); setMethod(option.id) }} /><span className="min-w-0 flex-1">{option.name}</span><span>{convertToLocale({ amount: option.amount, currency_code: cart.currency_code })}</span></label>)}
            {valid && !loading && <button type="button" className="mt-2 text-xs underline underline-offset-4" onClick={() => setRefresh(value => value + 1)}>Refresh delivery and totals</button>}
          </section>
          <div className={styles.paymentNotes}>
            <section className="rounded-lg border border-[#d8c9be] bg-[#f6f1eb] p-3 sm:p-2.5"><h2 className="text-sm font-medium">Pay Later</h2><p className="mt-2 text-xs leading-5">Place your order now. Our team will contact you to confirm your order and arrange payment.</p><p className="mt-1 text-[11px] leading-4 text-[#766c63]">No payment details are collected at checkout.</p></section>
            <label className="block min-w-0 text-xs leading-4">Order notes (optional)<textarea name="notes" maxLength={2000} rows={2} value={notes} onChange={event => { setQuoteId(""); setNotes(event.target.value) }} className="mt-1 block h-12 w-full resize-y rounded-md border border-[#cfc5bb] p-2 text-base sm:text-[13px]" /><span className="mt-1 block text-[11px] leading-4 text-[#766c63]">Please do not include medical details or payment credentials.</span></label>
          </div>
        </div>
      </fieldset>
      <div className={styles.actionPanel}>
        <p className="mt-3 text-xs font-medium">Payment status: Awaiting Payment</p>
        <p className="mt-1 text-[11px] leading-4 text-[#766c63]">Your order will be submitted for review. Submission does not confirm payment or dispatch.</p>
        {error && <div role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800">{error}</div>}
        <div className={styles.submitRow}><div className={styles.actionTotal}><span>{!quoteId && !cart.shipping_methods?.length ? "Total before shipping" : "Total"}</span><strong>{convertToLocale({ amount: cart.total ?? 0, currency_code: cart.currency_code })}</strong></div>
        <button type="submit" disabled={!quoteId || !valid || loading || placing || !marketReady} className="mt-3 min-h-11 w-full rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] px-4 py-2.5 text-xs font-medium uppercase tracking-widest text-white disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10">{placing ? "Placing your order…" : loading ? "Updating totals…" : "Place Order"}</button>
        </div>
      </div>
      </div>
    </div>
  </form>
}
