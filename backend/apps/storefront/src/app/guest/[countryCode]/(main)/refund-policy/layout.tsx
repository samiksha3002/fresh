import { generateMetadata as metadata } from "app/[countryCode]/(main)/refund-policy/layout"
import { guest } from "@lib/util/guest-render"

export { default } from "app/[countryCode]/(main)/refund-policy/layout"
export const generateMetadata = guest(metadata)
