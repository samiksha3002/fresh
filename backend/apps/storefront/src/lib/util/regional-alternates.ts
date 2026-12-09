import { buildCanonicalUrl } from "./canonical-url"

export const regionalLocales: Record<string, string> = { us: "en-US", gb: "en-GB", au: "en-AU" }

export function validHandle(handle: unknown, nested = false): handle is string {
  return typeof handle === "string" && !!handle && !/[\\?#\u0000-\u001f]/.test(handle) &&
    (nested || !handle.includes("/")) && handle.split("/").every(part => !!part && part !== "." && part !== "..")
}

export function regionalAlternates(options: Parameters<typeof buildCanonicalUrl>[0], countries: string[]) {
  return {
    canonical: buildCanonicalUrl(options),
    languages: Object.fromEntries(Array.from(new Set(countries)).filter(country => regionalLocales[country]).map(country => [
      regionalLocales[country], buildCanonicalUrl({ ...options, countryCode: country }),
    ])),
  }
}
