export type CheckoutAddress = {
  full_name: string; email: string; phone: string; address_1: string; address_2: string
  city: string; province: string; postal_code: string; country_code: string
}
export const provinceCodes: Record<string, string[]> = {
  us: "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "),
  au: "ACT NSW NT QLD SA TAS VIC WA".split(" "),
}
export function addressErrors(address: CheckoutAddress) {
  const errors: Partial<Record<keyof CheckoutAddress, string>> = {}
  for (const key of ["full_name", "email", "phone", "address_1", "city", "province", "postal_code", "country_code"] as const) {
    if (!address[key].trim()) errors[key] = "This field is required."
  }
  if (address.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) errors.email = "Enter a valid email address."
  if (address.phone && !/^\+[1-9]\d{7,14}$/.test(address.phone)) errors.phone = "Include + and your country code, using 8–15 digits."
  if (provinceCodes[address.country_code] && !provinceCodes[address.country_code].includes(address.province.toUpperCase())) errors.province = "Select a valid state / province."
  const postal: Record<string, RegExp> = { us: /^\d{5}(-\d{4})?$/, gb: /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i, au: /^\d{4}$/ }
  if (!postal[address.country_code]) errors.country_code = "Choose USA, United Kingdom or Australia."
  else if (address.postal_code && !postal[address.country_code].test(address.postal_code)) errors.postal_code = "Enter a valid postal code for this country."
  return errors
}
