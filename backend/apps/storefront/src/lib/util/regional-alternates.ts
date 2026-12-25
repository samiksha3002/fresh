import { buildCanonicalUrl } from "./canonical-url"

export const regionalLocales: Record<string, string> = { us: "en-US", gb: "en-GB", au: "en-AU" }

export function validHandle(handle: unknown, nested = false): handle is string {
  return typeof handle === "string" && !!handle && !/[\\?#\u0000-\u001f]/.test(handle) &&
    (nested || !handle.includes("/")) && handle.split("/").every(part => !!part && part !== "." && part !== "..")
}

export function regionalAlternates(options: Parameters<typeof buildCanonicalUrl>[0], countries: string[]) {
  const supported = Array.from(new Set(countries)).filter(country => regionalLocales[country])
  const regional = (countryCode: string) => buildCanonicalUrl({ ...options, countryCode })
  return {
    canonical: buildCanonicalUrl(options),
    languages: {
      ...Object.fromEntries(supported.map(country => [regionalLocales[country], regional(country)])),
      // Visitors outside the listed markets get the US version when it exists.
      ...(supported.includes("us") ? { "x-default": regional("us") } : {}),
    } as Record<string, string>,
  }
}
