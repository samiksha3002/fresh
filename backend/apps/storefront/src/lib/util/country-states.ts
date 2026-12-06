export type StateOption = { code: string; name: string }

export const COUNTRY_STATES: Record<string, StateOption[]> = {
  us: [
    { code: "AL", name: "Alabama" },
    { code: "AK", name: "Alaska" },
    { code: "AZ", name: "Arizona" },
    { code: "AR", name: "Arkansas" },
    { code: "CA", name: "California" },
    { code: "CO", name: "Colorado" },
    { code: "CT", name: "Connecticut" },
    { code: "DE", name: "Delaware" },
    { code: "DC", name: "District of Columbia" },
    { code: "FL", name: "Florida" },
    { code: "GA", name: "Georgia" },
    { code: "HI", name: "Hawaii" },
    { code: "ID", name: "Idaho" },
    { code: "IL", name: "Illinois" },
    { code: "IN", name: "Indiana" },
    { code: "IA", name: "Iowa" },
    { code: "KS", name: "Kansas" },
    { code: "KY", name: "Kentucky" },
    { code: "LA", name: "Louisiana" },
    { code: "ME", name: "Maine" },
    { code: "MD", name: "Maryland" },
    { code: "MA", name: "Massachusetts" },
    { code: "MI", name: "Michigan" },
    { code: "MN", name: "Minnesota" },
    { code: "MS", name: "Mississippi" },
    { code: "MO", name: "Missouri" },
    { code: "MT", name: "Montana" },
    { code: "NE", name: "Nebraska" },
    { code: "NV", name: "Nevada" },
    { code: "NH", name: "New Hampshire" },
    { code: "NJ", name: "New Jersey" },
    { code: "NM", name: "New Mexico" },
    { code: "NY", name: "New York" },
    { code: "NC", name: "North Carolina" },
    { code: "ND", name: "North Dakota" },
    { code: "OH", name: "Ohio" },
    { code: "OK", name: "Oklahoma" },
    { code: "OR", name: "Oregon" },
    { code: "PA", name: "Pennsylvania" },
    { code: "RI", name: "Rhode Island" },
    { code: "SC", name: "South Carolina" },
    { code: "SD", name: "South Dakota" },
    { code: "TN", name: "Tennessee" },
    { code: "TX", name: "Texas" },
    { code: "UT", name: "Utah" },
    { code: "VT", name: "Vermont" },
    { code: "VA", name: "Virginia" },
    { code: "WA", name: "Washington" },
    { code: "WV", name: "West Virginia" },
    { code: "WI", name: "Wisconsin" },
    { code: "WY", name: "Wyoming" },
  ],

  au: [
    { code: "ACT", name: "Australian Capital Territory" },
    { code: "NSW", name: "New South Wales" },
    { code: "NT", name: "Northern Territory" },
    { code: "QLD", name: "Queensland" },
    { code: "SA", name: "South Australia" },
    { code: "TAS", name: "Tasmania" },
    { code: "VIC", name: "Victoria" },
    { code: "WA", name: "Western Australia" },
  ],

  // UK me "state" nahi hota; ISO 3166-2:GB ke four nations rakhe hain.
  // UI me ye optional dikhta hai.
  gb: [
    { code: "ENG", name: "England" },
    { code: "NIR", name: "Northern Ireland" },
    { code: "SCT", name: "Scotland" },
    { code: "WLS", name: "Wales" },
  ],


}

/** Country ke states; list na ho to null (tab UI text input dikhayega) */
export const getStates = (country?: string | null): StateOption[] | null =>
  COUNTRY_STATES[(country || "").toLowerCase()] ?? null

/** <option value> aur cart.shipping_address.province me jo jayega */
export const provinceValue = (_country: string, option: StateOption) => option.name

/**
 * Purana / free-text province ("arizona", "AZ", "us-az") ko dropdown ki
 * valid value me badalta hai. Match na mile to "" (user dobara chunega).
 */
export const normalizeProvince = (
  country: string | null | undefined,
  raw: string | null | undefined
) => {
  const states = getStates(country)
  const value = (raw || "").trim()

  if (!states) {
    return value
  }

  if (!value) {
    return ""
  }

  const lower = value.toLowerCase()
  const cc = (country || "").toLowerCase()

  const match = states.find(
    (s) =>
      s.name.toLowerCase() === lower ||
      s.code.toLowerCase() === lower ||
      `${cc}-${s.code}`.toLowerCase() === lower
  )

  return match ? provinceValue(cc, match) : ""
}