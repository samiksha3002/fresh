import importedIds from "./rs-imported-product-ids.json"

export const RS_MARKET_POLICY = "rs-country-v1"
export const rsImportedIds = new Set<string>(importedIds)

export function isRestrictedProduct(product: { id?: string }) {
  return !!product.id && rsImportedIds.has(product.id)
}

export function productAllowedInCountry(product: { id?: string; metadata?: Record<string, any> | null }, country?: string) {
  if (!isRestrictedProduct(product)) return true
  if (!country || !["us", "gb", "au"].includes(country)) return false
  const clearance = product.metadata?.rs_market_clearance?.[country]
  return clearance?.status === "cleared" && clearance.policy === RS_MARKET_POLICY &&
    typeof clearance.evidence_sha256 === "string" && /^[a-f0-9]{64}$/.test(clearance.evidence_sha256)
}

export function matchingCountry(regionCountries: string[], explicitCountries: unknown[] = []) {
  const countries = regionCountries.map(c => c.toLowerCase())
  const explicit = explicitCountries.filter(c => c !== undefined && c !== null && c !== "")
  if (explicit.some(c => typeof c !== "string")) return undefined
  const unique = [...new Set(explicit.map(c => String(c).toLowerCase()))]
  if (unique.length > 1) return undefined
  if (unique.length === 1) return countries.includes(unique[0]) ? unique[0] : undefined
  return countries.length === 1 ? countries[0] : undefined
}
