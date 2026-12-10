import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const pages = {
  contact: { title: "Contact", description: "Contact Kovea Touch for help with products, orders and delivery. Find our customer support email and WhatsApp contact details." },
  faq: { title: "Frequently Asked Questions", description: "Find answers to common Kovea Touch questions about shopping, delivery, returns and getting help with an existing order." },
  "track-order": { title: "Track Your Order", description: "Find out how to check a Kovea Touch order using your shipping confirmation, or contact customer support for an order update." },
}
type SupportPageKind = keyof typeof pages

export async function supportMetadata(kind: SupportPageKind, countryCode: string): Promise<Metadata> {
  const countries = await getRegionalCountries()
  if (!countries.includes(countryCode)) notFound()
  return {
    title: `${pages[kind].title} | Kovea Touch`,
    description: pages[kind].description,
    alternates: regionalAlternates({ countryCode, segments: [kind] }, countries),
  }
}

function ContactDetails() {
  return (
    <ul className="space-y-3">
      <li>Email: <a className="underline" href="mailto:support@koveatouch.com">support@koveatouch.com</a></li>
      <li>WhatsApp: <a className="underline" href="https://wa.me/918668782155" target="_blank" rel="noopener noreferrer">+91 86687 82155</a></li>
    </ul>
  )
}

export default function SupportPage({ kind }: { kind: SupportPageKind }) {
  return (
    <div className="content-container max-w-3xl py-16 md:py-24 text-[#302b27]">
      <h1 className="mb-8 text-3xl font-medium md:text-4xl">{pages[kind].title}</h1>
      <div className="space-y-6 text-sm leading-7 md:text-base">
        {kind === "contact" && (
          <>
            <p>Need help with a product, delivery or an existing order? Contact the Kovea Touch team using the details below.</p>
            <ContactDetails />
            <p>For help with an order, include your order number so we can identify your purchase.</p>
          </>
        )}
        {kind === "faq" && (
          <>
            <details className="border-b pb-4" open>
              <summary className="cursor-pointer font-medium">Where can I shop?</summary>
              <p className="mt-3">Kovea Touch serves the United States, United Kingdom and Australia. Select your country to view the regional storefront and currency.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">Where can I find delivery information?</summary>
              <p className="mt-3">See our <LocalizedClientLink className="underline" href="/shipping-policy">Shipping Policy</LocalizedClientLink> for delivery information. Shipping options and charges are shown at checkout.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How do I check an existing order?</summary>
              <p className="mt-3">Visit <LocalizedClientLink className="underline" href="/track-order">Track Your Order</LocalizedClientLink> for guidance on checking your shipment or requesting an order update.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How can I ask about a return?</summary>
              <p className="mt-3">Read our <LocalizedClientLink className="underline" href="/refund-policy">Refund Policy</LocalizedClientLink>, then <LocalizedClientLink className="underline" href="/contact">contact us</LocalizedClientLink> with your order number and the items concerned.</p>
            </details>
          </>
        )}
        {kind === "track-order" && (
          <>
            <p>If you have received a shipping confirmation with a tracking number or carrier link, use those details to check your shipment directly with the carrier.</p>
            <p>If you cannot find tracking details or need an update, contact us with your order number and the email address used for your purchase.</p>
            <ContactDetails />
          </>
        )}
      </div>
      <nav aria-label="Customer support" className="mt-12 flex flex-wrap gap-x-6 gap-y-3 border-t pt-6 text-sm">
        {Object.entries(pages).map(([path, page]) => (
          <LocalizedClientLink key={path} href={`/${path}`} className="underline" aria-current={kind === path ? "page" : undefined}>
            {page.title}
          </LocalizedClientLink>
        ))}
      </nav>
    </div>
  )
}
