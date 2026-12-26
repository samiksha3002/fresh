import EnquiryForm from "@modules/support/components/enquiry-form"
import BusinessContact from "@modules/support/components/business-contact"
import type { Metadata } from "next"

// Keep out of search until the consultation service is verified. When it is,
// replace robots with regional alternates and add the route to the sitemap.
export const metadata: Metadata = {
  title: "Dermatologist Consultation | Kovea Touch",
  description: "Share your skincare question with Kovea Touch for personalised guidance.",
  robots: { index: false, follow: true },
}

export default function DermatologistConsultationPage() {
  return (
    <main className="min-h-screen bg-white px-5 py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs uppercase tracking-[0.22em] text-[#987653]">
          Kovea Touch · Personalised Guidance
        </p>

        <h1 className="mt-4 text-3xl font-medium tracking-tight text-black sm:text-4xl">
          Let's talk about your skin.
        </h1>

        <p className="mt-3 text-sm leading-7 text-[#6b625a]">
          Have a skincare question? Share a few details with us
          and connect with our dermatologist for personalised guidance.
        </p>

        <EnquiryForm variant="consultation" />
        <div className="mt-8"><BusinessContact /></div>
      </div>
    </main>
  )
}
