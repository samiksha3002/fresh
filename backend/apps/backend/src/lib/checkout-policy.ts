import { MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"

export const PAY_LATER_PROVIDER = "pp_kovea-pay-later_manual"
export const checkoutPolicy = () => {
  const mode = process.env.CHECKOUT_PAYMENT_MODE || "online"
  if (!["online", "pay_later"].includes(mode)) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, "Invalid checkout payment mode")
  return { mode, provider_id: PAY_LATER_PROVIDER, countries: ["us", "gb", "au"] }
}
const text = (max = 150) => z.string().trim().min(1).max(max)
export const checkoutAddressSchema = z.object({
  full_name: text(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "Use an international number, for example +14155552671."),
  address_1: text(), address_2: z.string().trim().max(150).default(""),
  city: text(100), province: text(100), postal_code: text(20),
  country_code: z.enum(["us", "gb", "au"]),
}).strict().superRefine((address, context) => {
  const patterns = { us: /^\d{5}(-\d{4})?$/, au: /^\d{4}$/, gb: /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i }
  const provinces: Record<string, string[]> = {
    us: "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "),
    au: "ACT NSW NT QLD SA TAS VIC WA".split(" "),
  }
  if (provinces[address.country_code] && !provinces[address.country_code].includes(address.province.toUpperCase())) context.addIssue({ code: "custom", path: ["province"], message: "Choose a valid state or province code." })
  if (!patterns[address.country_code].test(address.postal_code)) context.addIssue({ code: "custom", path: ["postal_code"], message: "Enter a valid postal code for this country." })
}).transform(address => ({ ...address, province: address.country_code === "gb" ? address.province : address.province.toUpperCase() }))
export const quoteSchema = z.object({
  address: checkoutAddressSchema,
  shipping_option_id: z.string().max(100).optional(),
  notes: z.string().trim().max(2000).default(""),
  promo_codes: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
}).strict()
export type CheckoutQuoteInput = z.infer<typeof quoteSchema>

// Quotes compare server-calculated values, never client-submitted prices.
export const cartFingerprint = (cart: any) => JSON.stringify({
  currency: cart.currency_code, region: cart.region_id, total: Number(cart.total),
  subtotal: Number(cart.item_subtotal), tax: Number(cart.tax_total), discount: Number(cart.discount_total),
  address: cart.shipping_address && ["first_name", "last_name", "phone", "address_1", "address_2", "city", "province", "postal_code", "country_code"].map(key => cart.shipping_address[key] || ""),
  email: cart.email,
  checkout: [cart.metadata?.checkout_payment_mode, cart.metadata?.payment_state, cart.metadata?.customer_notes],
  items: [...(cart.items || [])].map((item: any) => [item.id, item.variant_id, item.quantity, Number(item.unit_price), Number(item.total)]).sort(),
  shipping: (cart.shipping_methods || []).map((method: any) => [method.shipping_option_id, Number(method.amount)]),
})
