import Page, { generateMetadata as metadata } from "app/[countryCode]/(main)/categories/[...category]/page"
import { guestList } from "@lib/util/guest-render"

// Page 2 and later, rendered without cookies and cached. middleware.ts sends
// visitors without a cart, sign-in or filters here; the address stays ?page=2.
export const dynamic = "force-static"
export const revalidate = 3600

export default guestList(Page)
export const generateMetadata = guestList(metadata)
