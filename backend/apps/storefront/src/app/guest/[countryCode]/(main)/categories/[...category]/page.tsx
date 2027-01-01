import Page, { generateMetadata as metadata } from "app/[countryCode]/(main)/categories/[...category]/page"
import { guest } from "@lib/util/guest-render"

// Same page as the original route, rendered without cookies and cached.
// middleware.ts sends visitors without a cart, sign-in or filters here.
export const dynamic = "force-static"
export const revalidate = 3600

export default guest(Page)
export const generateMetadata = guest(metadata)
