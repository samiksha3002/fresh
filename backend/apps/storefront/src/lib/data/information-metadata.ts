import "server-only"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getRegionalCountries } from "./regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"

export async function informationMetadata(countryCode: string, route: string, title: string, description: string): Promise<Metadata> {
  const countries = await getRegionalCountries()
  if (!countries.includes(countryCode)) notFound()
  return {
    title: `${title} | Kovea Touch`,
    description,
    alternates: regionalAlternates({ countryCode, segments: [route] }, countries),
  }
}
