import SupportPage, { supportMetadata } from "@modules/support/templates"

type Props = { params: Promise<{ countryCode: string }> }
export async function generateMetadata({ params }: Props) {
  return supportMetadata("faq", (await params).countryCode)
}
export default function FAQPage() {
  return <SupportPage kind="faq" />
}
