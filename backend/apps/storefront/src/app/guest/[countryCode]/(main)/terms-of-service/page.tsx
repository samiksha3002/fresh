export { default, metadata } from "app/[countryCode]/(main)/terms-of-service/page"

// Same page as the original route, rendered without cookies and cached.
// middleware.ts sends visitors without a cart, sign-in or filters here.
export const dynamic = "force-static"
export const revalidate = 3600
