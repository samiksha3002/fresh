import { generateMetadata as metadata } from "app/[countryCode]/(main)/privacy-policy/layout"
import { guest } from "@lib/util/guest-render"

export { default } from "app/[countryCode]/(main)/privacy-policy/layout"
export const generateMetadata = guest(metadata)
