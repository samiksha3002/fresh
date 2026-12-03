import type { MetadataRoute } from "next"
import { sdk } from "@lib/config"
import { allPublishedBlogPosts } from "@lib/data/blog"
import { buildCanonicalUrl } from "@lib/util/canonical-url"

// This live base has no sitemap. Keep this addition scoped to the journal.
export const revalidate = 3600
const supportedCountries = new Set(
  (process.env.NEXT_PUBLIC_SUPPORTED_COUNTRIES || "us,au,in,de,dk,es")
    .split(",").map((country) => country.trim().toLowerCase()).filter(Boolean)
)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ regions }, posts] = await Promise.all([
    sdk.client.fetch<{ regions: { countries?: { iso_2: string }[] }[] }>(
      "/store/regions", { cache: "force-cache", next: { revalidate } }
    ),
    allPublishedBlogPosts(),
  ])
  const countries = new Set(regions.flatMap((region) =>
    (region.countries || []).map(({ iso_2 }) => iso_2.toLowerCase())
      .filter((country) => supportedCountries.has(country))
  ))
  return Array.from(countries).sort().flatMap((countryCode) => [
    { url: buildCanonicalUrl({ countryCode, segments: ["blog"] }) },
    ...posts.map((post) => ({
      url: buildCanonicalUrl({ countryCode, segments: ["blog", post.slug] }),
      lastModified: post.updated_at,
    })),
  ])
}
