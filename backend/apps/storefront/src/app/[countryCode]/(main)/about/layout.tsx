import { informationMetadata } from "@lib/data/information-metadata"

export async function generateMetadata({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  return informationMetadata(countryCode, "about", "About", "Learn about Kovea Touch and our approach to skincare and personal care.")
}

export default function InformationLayout({ children }: { children: React.ReactNode }) {
  return children
}
