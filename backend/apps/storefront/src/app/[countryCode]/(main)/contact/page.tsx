import SupportPage, { supportMetadata } from "@modules/support/templates"

type Props = { params: Promise<{ countryCode: string }> }
export async function generateMetadata({ params }: Props) {
  return supportMetadata("contact", (await params).countryCode)
}
export default function ContactPage() {
  return <SupportPage kind="contact" />
}
