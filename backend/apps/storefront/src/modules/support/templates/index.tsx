import BusinessContact from "@modules/support/components/business-contact"
import { businessContact } from "@lib/business-contact"
import EnquiryForm from "@modules/support/components/enquiry-form"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const pages = {
  contact: { title: "Contact Us", description: "Contact Kovea Touch for help with products, orders and delivery. Find our customer support email and WhatsApp contact details." },
  faq: { title: "Frequently Asked Questions", description: "What Kovea Touch is, where it delivers, how long delivery takes, how returns work and how to get help with an order." },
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
    <div className="space-y-2">
      <BusinessContact />
      <p className="text-sm">
        <a className="underline" href={businessContact.whatsapp} target="_blank" rel="noopener noreferrer">Chat with us on WhatsApp</a>
      </p>
    </div>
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
            <EnquiryForm />
            <p>For help with an order, include your order number so we can identify your purchase.</p>
          </>
        )}
        {kind === "faq" && (
          <>
            <details className="border-b pb-4" open>
              <summary className="cursor-pointer font-medium">What is Kovea Touch?</summary>
              <p className="mt-3">Kovea Touch is an online skincare and hair care store based in Nagpur, India. It sells products from many skincare and hair care brands and delivers to the United States, the United Kingdom and Australia. Read more <LocalizedClientLink className="underline" href="/about">about us</LocalizedClientLink>.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">Where can I shop?</summary>
              <p className="mt-3">Kovea Touch serves the United States, United Kingdom and Australia. Select your country to view the regional storefront and currency.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">What does Kovea Touch sell?</summary>
              <p className="mt-3">Skincare and hair care, including cleansers, serums, moisturizers, sunscreens and shampoos, from brands such as CeraVe, COSRX, The Ordinary and Beauty of Joseon. <LocalizedClientLink className="underline" href="/store">Browse all products</LocalizedClientLink>.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How do I place an order and pay?</summary>
              <p className="mt-3">Add products to your cart, enter your shipping address and select Place Order. No payment details are collected at checkout. Our team will contact you to confirm your order and arrange payment. See <LocalizedClientLink className="underline" href="/how-to-order">How to order</LocalizedClientLink> for each step.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How long does delivery take?</summary>
              <p className="mt-3">Delivery to the United States, the United Kingdom and Australia takes 15-20 days. Shipping options and charges are shown at checkout once you have entered your address. See our <LocalizedClientLink className="underline" href="/shipping-policy">Shipping Policy</LocalizedClientLink> for details.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How do I check an existing order?</summary>
              <p className="mt-3">Visit <LocalizedClientLink className="underline" href="/track-order">Track Your Order</LocalizedClientLink> for guidance on checking your shipment or requesting an order update.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">Can I return a product?</summary>
              <p className="mt-3">You may return most new, unopened items within 30 days of delivery for a full refund. Read our <LocalizedClientLink className="underline" href="/refund-policy">Refund Policy</LocalizedClientLink>, then <LocalizedClientLink className="underline" href="/contact">contact us</LocalizedClientLink> with your order number and the items concerned.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">Who pays for return shipping, and when will I get my refund?</summary>
              <p className="mt-3">We pay the return shipping costs if the return is a result of our error, such as an incorrect or defective item. You should expect your refund within three weeks of giving your package to the return shipper, and often sooner.</p>
            </details>
            <details className="border-b pb-4">
              <summary className="cursor-pointer font-medium">How do I contact Kovea Touch?</summary>
              <div className="mt-3"><ContactDetails /></div>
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
