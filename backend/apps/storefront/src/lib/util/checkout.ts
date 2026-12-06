export const CHECKOUT_COUNTRIES = {
  us: { name: "United States", currency: "usd", postalLabel: "ZIP code", postal: /^\d{5}(?:-\d{4})?$/ },
  gb: { name: "United Kingdom", currency: "gbp", postalLabel: "Postcode", postal: /^(?:GIR 0AA|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/i },
  au: { name: "Australia", currency: "aud", postalLabel: "Postcode", postal: /^\d{4}$/ },
} as const

export type CheckoutCountry = keyof typeof CHECKOUT_COUNTRIES
export const isCheckoutCountry = (value: string): value is CheckoutCountry =>
  Object.hasOwn(CHECKOUT_COUNTRIES, value)

export const validPostalCode = (country: string, postal: string) =>
  isCheckoutCountry(country) && CHECKOUT_COUNTRIES[country].postal.test((postal || "").trim())

export type CheckoutAddress = {
  first_name: string
  last_name: string
  address_1: string
  address_2: string
  city: string
  country_code: string
  province: string
  postal_code: string
  phone: string
}

export function addressError(address: CheckoutAddress): string | null {
  if (!isCheckoutCountry(address.country_code)) return "Shipping is available to the United States, United Kingdom and Australia only."
  if (![address.first_name, address.last_name, address.address_1, address.city].every(value => (value || "").trim())) return "Complete your name, street address and city."
  if (!validPostalCode(address.country_code, address.postal_code)) return `Enter a valid ${CHECKOUT_COUNTRIES[address.country_code].postalLabel}.`
  if (address.country_code !== "gb" && !address.province) return "Choose your state or territory."
  return null
}

export function countryPath(country: CheckoutCountry, currentPath: string) {
  // Accept only a local path and replace, rather than prepend, its country segment.
  const path = currentPath.startsWith("/") && !currentPath.startsWith("//") ? currentPath : "/"
  const withoutCountry = path.replace(/^\/[a-z]{2}(?=\/|\?|$)/i, "")
  return `/${country}${withoutCountry === "/" ? "" : withoutCountry}`
}
