import { informationMetadata } from "@lib/data/information-metadata"
import LoginTemplate from "@modules/account/templates/login-template"

export async function generateMetadata({ params }: { params: Promise<{ countryCode: string }> }) {
  const { countryCode } = await params
  return informationMetadata(countryCode, "account", "Sign In", "Sign in to your Kovea Touch account, or create one to save your addresses and see your orders.")
}

export default function Login() {
  return <LoginTemplate />
}
