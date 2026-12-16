import { informationMetadata } from "@lib/data/information-metadata"

export async function generateMetadata({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  return informationMetadata(countryCode, "refund-policy", "Refund Policy", "Read the refund and return policy for Kovea Touch.")
}

export default function InformationLayout({ children }: { children: React.ReactNode }) {
  return children
}
