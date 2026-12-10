import SupportPage, { supportMetadata } from "@modules/support/templates"

type Props = { params: Promise<{ countryCode: string }> }
export async function generateMetadata({ params }: Props) {
  return supportMetadata("track-order", (await params).countryCode)
}
export default function TrackOrderPage() {
  return <SupportPage kind="track-order" />
}
