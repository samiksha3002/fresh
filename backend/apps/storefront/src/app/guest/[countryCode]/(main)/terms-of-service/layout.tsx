import { generateMetadata as metadata } from "app/[countryCode]/(main)/terms-of-service/layout"
import { guest } from "@lib/util/guest-render"

export { default } from "app/[countryCode]/(main)/terms-of-service/layout"
export const generateMetadata = guest(metadata)
