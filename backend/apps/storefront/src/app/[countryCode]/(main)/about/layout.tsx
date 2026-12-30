import { informationMetadata } from "@lib/data/information-metadata"

export async function generateMetadata({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  return informationMetadata(countryCode, "about", "About Us", "Kovea Touch is an online skincare and hair care store based in Nagpur, India, delivering to the US, UK and Australia. Read our story and how to reach us.")
}

export default function InformationLayout({ children }: { children: React.ReactNode }) {
  return children
}
