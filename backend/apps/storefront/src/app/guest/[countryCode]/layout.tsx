import { buildCountries } from "@lib/data/build-catalog"

export { default } from "app/[countryCode]/layout"

// Same page as the original route, rendered without cookies and cached.
// middleware.ts sends visitors without a cart, sign-in or filters here.
export const dynamic = "force-static"
export const revalidate = 3600

// Home, store and information pages are built with each release. Products and
// categories are built on their first visit, then reused.
export async function generateStaticParams() {
  return (await buildCountries()).map((countryCode) => ({ countryCode }))
}
