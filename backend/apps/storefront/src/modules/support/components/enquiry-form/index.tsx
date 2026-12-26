"use client"

import { useState, type FormEvent } from "react"

const DELIVERY_ERROR = "Delivery could not be confirmed. Please email or phone us directly."

type Variant = "contact" | "consultation" | "newsletter"

const labels: Record<Variant, { form: string; submit: string; note: string }> = {
  contact: { form: "Customer enquiry", submit: "Send enquiry", note: "Please avoid including sensitive medical or payment information." },
  consultation: { form: "Consultation request", submit: "Request consultation", note: "Please avoid including sensitive medical information in this form." },
  newsletter: { form: "Newsletter request", submit: "Request updates", note: "This does not automatically enroll you in marketing emails." },
}

export default function EnquiryForm({ variant = "contact" }: { variant?: Variant }) {
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const payload =
      variant === "newsletter"
        ? { ...values, kind: "newsletter", name: "Newsletter request", message: "Please contact me about subscribing to Kovea Touch updates." }
        : variant === "consultation"
          ? { ...values, kind: "consultation" }
          : values
    setPending(true)
    setStatus("")
    try {
      // Customer details travel in the request body only, never in the URL.
      const response = await fetch("/api/business-enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => null)
      setStatus(result?.message ?? DELIVERY_ERROR)
      if (response.ok) form.reset()
    } catch {
      setStatus(DELIVERY_ERROR)
    } finally {
      setPending(false)
    }
  }

  const text = labels[variant]
  const field = "mt-2 block w-full rounded border border-[#c9c2bb] bg-white p-3 text-base text-black md:text-sm"

  return (
    <form method="post" onSubmit={submit} className={variant === "newsletter" ? "space-y-4" : "mt-8 space-y-5"} aria-label={text.form}>
      {variant === "contact" && (
        <label className="block">
          How can we help?
          <select name="kind" className={field} defaultValue="enquiry">
            <option value="enquiry">General or product enquiry</option>
            <option value="support">Help with an order or delivery</option>
            <option value="return">Return or refund request</option>
          </select>
        </label>
      )}
      {variant !== "newsletter" && (
        <label className="block">Full name<input name="name" autoComplete="name" required maxLength={100} className={field} /></label>
      )}
      <label className="block">Email<input name="email" type="email" autoComplete="email" required maxLength={254} className={field} /></label>
      {variant !== "newsletter" && (
        <label className="block">
          Phone{variant === "contact" && " (optional)"}
          <input name="phone" type="tel" autoComplete="tel" required={variant === "consultation"} maxLength={40} className={field} />
        </label>
      )}
      {variant === "contact" && (
        <label className="block">Order number (optional)<input name="orderNumber" maxLength={50} className={field} /></label>
      )}
      {variant === "consultation" && (
        <>
          <label className="block">
            What would you like help with?
            <select name="concern" required defaultValue="" className={field}>
              <option value="" disabled>Select your skincare concern</option>
              <option value="Acne and breakouts">Acne and breakouts</option>
              <option value="Pigmentation and dark spots">Pigmentation and dark spots</option>
              <option value="Sensitive skin">Sensitive skin</option>
              <option value="Fine lines and aging">Fine lines and aging</option>
              <option value="Product selection or skincare routine">Product selection or skincare routine</option>
              <option value="Other concern">Other concern</option>
            </select>
          </label>
          <label className="block">
            What time is convenient for you?
            <select name="preferredTime" required defaultValue="" className={field}>
              <option value="" disabled>Select your preferred consultation time</option>
              <option value="morning">Morning (9 AM – 12 PM)</option>
              <option value="afternoon">Afternoon (12 PM – 4 PM)</option>
              <option value="evening">Evening (4 PM – 8 PM)</option>
              <option value="anytime">Any time is convenient</option>
            </select>
          </label>
        </>
      )}
      {variant !== "newsletter" && (
        <label className="block">Your question<textarea name="message" required minLength={10} maxLength={3000} rows={5} className={field} /></label>
      )}
      <div hidden aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="text-xs leading-5">{text.note}</p>
      <button type="submit" disabled={pending} className="min-h-11 rounded bg-black px-5 py-3 text-sm text-white disabled:opacity-50">
        {pending ? "Sending…" : text.submit}
      </button>
      <p role="status" aria-live="polite" className="text-sm leading-6">{status}</p>
    </form>
  )
}
