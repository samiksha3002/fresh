import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows"
import { PAY_LATER_PROVIDER } from "../lib/checkout-policy"

// Explicit release action, never called by a loader or migration.
// Preserves all existing payment providers and every shipping/tax setting.
export default async function configurePayLaterRegions({ container }: ExecArgs) {
  if (process.env.KOVEA_APPROVE_MANUAL_PAYMENT_REGIONS !== "yes") throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Set the explicit region-configuration approval flag after release approval")
  const { data: regions } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "region", fields: ["id", "currency_code", "countries.iso_2", "payment_providers.id"],
  })
  const expected = { us: "usd", gb: "gbp", au: "aud" }
  const covered = new Set<string>()
  const targets: { id: string; providers: string[] }[] = []
  for (const region of regions) {
    const countryCodes = region.countries?.map(country => country?.iso_2).filter(Boolean) || []
    const supported = countryCodes.filter(country => expected[country!])
    if (!supported.length) continue
    if (supported.some(country => expected[country!] !== region.currency_code)) throw new MedusaError(MedusaError.Types.INVALID_DATA, "A supported region has an unexpected currency. Review it manually")
    supported.forEach(country => covered.add(country!))
    const providers = (region.payment_providers || []).map(provider => provider!.id)
    targets.push({ id: region.id, providers })
  }
  if (covered.size !== 3) throw new MedusaError(MedusaError.Types.INVALID_DATA, "A supported market region is missing. Checkout has not been enabled")
  for (const region of targets) {
    if (region.providers.includes(PAY_LATER_PROVIDER)) continue
    await updateRegionsWorkflow(container).run({ input: { selector: { id: region.id }, update: { payment_providers: [...region.providers, PAY_LATER_PROVIDER] } } })
  }

  container.resolve(ContainerRegistrationKeys.LOGGER).info("Pay Later provider linked to existing US, GB and AU regions; existing provider links preserved")
}
