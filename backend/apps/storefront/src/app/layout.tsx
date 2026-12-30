
import { organization, website } from "@lib/util/structured-data"
import { serializeProductJsonLd } from "@lib/util/product-jsonld"
import { getBaseURL } from "@lib/util/env"
import { Metadata } from "next"
import { Noto_Sans } from "next/font/google"

import "styles/globals.css"

import WhatsAppPopup from "@modules/common/components/whatsapp-popup"
import ConsultationPopup from "@modules/common/components/consultation-popup"
import AnalyticsConsentBanner from "@modules/common/components/analytics-consent"

const notoSans = Noto_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-sans",
})

export const metadata: Metadata = {
  metadataBase: new URL(getBaseURL()),
  openGraph: { type: "website", siteName: "Kovea Touch" },
}

export default function RootLayout(props: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="light" className={notoSans.variable}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd({ "@context": "https://schema.org", "@graph": [organization, website] }) }} />
        <main className="relative">
          {props.children}
        </main>

        <div data-testid="storefront-support" className="flex flex-wrap items-center justify-center gap-4 px-4 pt-4 pb-[calc(1rem+var(--mobile-cart-height,0px))] lg:block lg:p-0">
          <ConsultationPopup />
          <WhatsAppPopup />
          <AnalyticsConsentBanner />
        </div>
      </body>
    </html>
  )
}
