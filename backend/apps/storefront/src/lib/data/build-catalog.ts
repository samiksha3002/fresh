import { regionalLocales } from "@lib/util/regional-alternates"
import { listRegions } from "./regions"

const ATTEMPTS = 3
const TIMEOUT_MS = 20000

// Catalog reads made while building must succeed. Returning an empty list
// instead lets the build report success, but those pages then answer 500.
export async function readForBuild<T>(
  label: string,
  read: () => Promise<T>,
  problem: (value: T) => string | undefined
): Promise<T> {
  let reason = ""
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const value = await Promise.race([
        read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`no answer within ${TIMEOUT_MS / 1000} seconds`)), TIMEOUT_MS)
        }),
      ])
      const found = problem(value)
      if (!found) return value
      reason = found
    } catch (error) {
      reason = (error as Error | undefined)?.message || "unknown error"
    } finally {
      if (timer) clearTimeout(timer)
    }
    console.warn(`Store catalog read failed (${label}, attempt ${attempt} of ${ATTEMPTS}): ${reason}`)
  }
  throw new Error(
    `BUILD STOPPED: the store API did not return complete ${label} data (${reason}). ` +
    "Check that the Medusa backend is healthy, then build again."
  )
}

export async function buildCountries() {
  const markets = Object.keys(regionalLocales)
  const countriesOf = (regions: Awaited<ReturnType<typeof listRegions>>) =>
    regions.flatMap(region => (region.countries || []).map(country => country.iso_2))
      .filter((country): country is string => !!country)
  const regions = await readForBuild("region", listRegions, value => {
    if (!Array.isArray(value)) return "invalid region list"
    const found = countriesOf(value)
    const missing = markets.filter(market => !found.includes(market))
    return missing.length ? `missing markets: ${missing.join(", ")}` : undefined
  })
  return countriesOf(regions)
}

// Every row needs a handle; without one the page cannot be addressed.
export function handleProblem(rows: { handle?: string | null }[] | undefined, required = true) {
  if (!Array.isArray(rows)) return "invalid list"
  if (required && !rows.length) return "empty list"
  return rows.every(row => row?.handle) ? undefined : "row without a handle"
}
