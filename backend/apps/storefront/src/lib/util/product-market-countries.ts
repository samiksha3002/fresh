// Original products retain their current regional behavior. Imported product
// alternates mirror the backend's explicit, evidence-backed market clearance.
export function productMarketCountries(metadata: Record<string, any> | null | undefined, countries: string[]) {
  if (!metadata?.rs_source_product_id) return countries
  return countries.filter(country => {
    const clearance = metadata.rs_market_clearance?.[country]
    return clearance?.status === "cleared" && clearance.policy === "rs-country-v1" &&
      typeof clearance.evidence_sha256 === "string" && /^[a-f0-9]{64}$/.test(clearance.evidence_sha256)
  })
}
