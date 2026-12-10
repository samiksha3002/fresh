import { getCartId } from "@lib/data/cookies"
import CartRegionGuard from "@modules/layout/components/cart-region-guard"

export default async function CountryLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await params
  return (
    <CartRegionGuard
      key={countryCode}
      countryCode={countryCode}
      hasCart={!!(await getCartId())}
    >
      {children}
    </CartRegionGuard>
  )
}
