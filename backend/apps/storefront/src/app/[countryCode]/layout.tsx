import { retrieveCart } from "@lib/data/cart"
import { getCartId } from "@lib/data/cookies"
import CartRegionGuard from "@modules/layout/components/cart-region-guard"

// These pages can contain a cart, account or signed-in prices. Render every
// request separately; only app/guest, which never sees cookies, is cached.
export const dynamic = "force-dynamic"

export default async function CountryLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await params
  // This cart was just read live. If it already belongs to this country there
  // is nothing to update, so the page can show at once.
  const hasCart = !!(await getCartId())
  const cart = hasCart ? await retrieveCart() : null
  const cartMatchesCountry = !!cart?.region?.countries?.some(
    (country) => country.iso_2?.toLowerCase() === countryCode.toLowerCase()
  )
  return (
    <CartRegionGuard
      key={countryCode}
      countryCode={countryCode}
      hasCart={hasCart && !cartMatchesCountry}
    >
      {children}
    </CartRegionGuard>
  )
}
