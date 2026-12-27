import { generateMetadata as metadata } from "app/[countryCode]/(main)/about/layout"
import { guest } from "@lib/util/guest-render"

export { default } from "app/[countryCode]/(main)/about/layout"
export const generateMetadata = guest(metadata)
