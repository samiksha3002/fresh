"use client"

import { businessContact } from "@lib/business-contact"
import { useState, useTransition } from "react"
import { updateRegion } from "@lib/data/cart"
import Link from "next/link"
import styles from "./styles.module.css"

const markets = { us: "United States", gb: "United Kingdom", au: "Australia" }

export default function ProductServicePanel({
  countryCode,
  handle,
  paymentMethods,
}: {
  countryCode: string
  handle: string
  paymentMethods: string[]
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const cards = [
    {
      icon: "delivery",
      title: "Shipping to your door",
      text: `Shipping charges and available delivery options for ${
        markets[countryCode as keyof typeof markets]
      } are shown at checkout.`,
      href: "shipping-policy",
      label: "Learn more",
    },
    {
      icon: "support",
      title: "A little guidance?",
      text: "Our team can help with products, delivery and your order.",
      href: "contact",
      label: "Contact our team",
    },
    {
      icon: "returns",
      title: "Returns & refunds",
      text: "Most new, unopened items can be returned within 30 days of delivery. Policy conditions apply.",
      href: "refund-policy",
      label: "Read the policy",
    },
    {
      icon: "payment",
      title: "Payment at checkout",
      text: paymentMethods.length
        ? `Supported for your destination: ${paymentMethods.join(
            ", "
          )}. Available options are confirmed at checkout.`
        : "Available payment options are displayed during checkout for your destination.",
      href: "faq",
      label: "Shopping questions",
    },
  ]
  return (
    <aside
      aria-label="Delivery and customer care"
      className={`space-y-3 md:col-start-2 xl:col-auto ${styles.panel}`}
    >
      <div className="border border-[#ded6cd] bg-[#f8f5f0] p-5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#96745c]">
          Your destination
        </p>
        <label
          htmlFor="product-destination"
          className="mt-3 block text-sm text-[#2b2724]"
        >
          Delivering to
        </label>
        <select
          id="product-destination"
          value={countryCode}
          disabled={pending}
          aria-label="Change delivery country"
          className="mt-2 w-full border border-[#ded6cd] bg-white p-2 text-sm"
          onChange={(event) => {
            const country = event.target.value
            setError("")
            startTransition(async () => {
              try {
                await updateRegion(country, `/products/${handle}`)
              } catch (error) {
                if (error instanceof Error && error.message === "NEXT_REDIRECT")
                  throw error
                setError("Could not change destination. Please try again.")
              }
            })
          }}
        >
          {Object.entries(markets).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
        {pending && (
          <p role="status" className="mt-2 text-xs">
            Updating destination...
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs">
            {error}
          </p>
        )}
      </div>
      <div className="divide-y divide-[#ded6cd] border border-[#ded6cd]">
        {cards.map((card) => (
          <div key={card.title} className="flex gap-3 p-5">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              className="mt-0.5 h-5 w-5 shrink-0 text-[#96745c]"
            >
              {card.icon === "delivery" ? (
                <>
                  <path d="M3 6h11v12H3zM14 10h4l3 4v4h-7" />
                  <circle cx="7" cy="18" r="2" />
                  <circle cx="18" cy="18" r="2" />
                </>
              ) : card.icon === "support" ? (
                <>
                  <path d="M4 13v-2a8 8 0 0 1 16 0v2M4 11h3v7H4zM17 11h3v7h-3zM20 18c0 3-4 3-7 3" />
                </>
              ) : card.icon === "returns" ? (
                <>
                  <path d="M4 9a8 8 0 1 1 0 7M4 3v6h6" />
                </>
              ) : (
                <>
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <path d="M2 10h20M6 15h4" />
                </>
              )}
            </svg>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#2b2724]">
                {card.title}
              </h2>
              <p className="mt-2 text-xs leading-6 text-[#6d655f]">
                {card.text}
              </p>
              <Link
                href={`/${countryCode}/${card.href}`}
                className="mt-2 inline-block text-xs text-[#6f513b] underline underline-offset-4"
              >
                {card.label}
              </Link>
              {card.icon === "support" && (
                <a
                  href={`mailto:${businessContact.email}`}
                  className="mt-2 block break-all text-xs text-[#6f513b] underline underline-offset-4"
                >
                  Email support
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}
