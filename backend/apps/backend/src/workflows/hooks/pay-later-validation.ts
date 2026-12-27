import { completeCartWorkflow } from "@medusajs/medusa/core-flows"
import { MedusaError } from "@medusajs/framework/utils"
import { cartFingerprint, checkoutAddressSchema, checkoutPolicy, PAY_LATER_PROVIDER } from "../../lib/checkout-policy"
import { CHECKOUT_MODULE } from "../../modules/checkout"
import CheckoutModuleService from "../../modules/checkout/service"

completeCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  if (checkoutPolicy().mode !== "pay_later") return
  const [session] = await container.resolve<CheckoutModuleService>(CHECKOUT_MODULE).listCheckoutSessions({ cart_id: cart.id })
  const address = cart.shipping_address
  const valid = checkoutAddressSchema.safeParse({
    ...Object.fromEntries(["address_1", "address_2", "city", "province", "postal_code", "country_code", "phone"].map(key => [key, address?.[key] || ""])),
    full_name: [address?.first_name, address?.last_name].filter(Boolean).join(" "), email: cart.email,
  })
  if (!valid.success || session?.state !== "completing" || session.fingerprint !== cartFingerprint(cart) || cart.metadata?.checkout_payment_mode !== "pay_later" ||
      cart.payment_collection?.payment_sessions?.some(session => session.provider_id !== PAY_LATER_PROVIDER)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Use the validated Pay Later checkout")
  }
})
