import { generateMetadata as metadata } from "app/[countryCode]/(main)/shipping-policy/layout"
import { guest } from "@lib/util/guest-render"

export { default } from "app/[countryCode]/(main)/shipping-policy/layout"
export const generateMetadata = guest(metadata)
