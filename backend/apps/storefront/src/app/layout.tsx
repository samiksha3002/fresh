
import { organization } from "@lib/util/structured-data"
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
}

export default function RootLayout(props: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="light">
      <body className={notoSans.variable}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd({ "@context": "https://schema.org", ...organization }) }} />
        <main className="relative">
          {props.children}
        </main>

        <ConsultationPopup />
        <WhatsAppPopup />
        <AnalyticsConsentBanner />
      </body>
    </html>
  )
}
