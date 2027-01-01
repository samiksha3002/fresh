import type { MetadataRoute } from "next"
import { readForBuild } from "@lib/data/build-catalog"
import { allPublishedBlogPosts } from "@lib/data/blog"
import { getRegionalMarkets, hasCategoryProducts, listIndexableCategories, listIndexableProducts } from "@lib/data/regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"

// Reading the whole catalogue takes many backend calls, so crawlers get a saved
// copy that is refreshed in the background. When a refresh fails because the
// backend is slow or down, the last complete copy stays in place.
export const dynamic = "force-static"
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.NEXT_PHASE !== "phase-production-build") return readSitemap()
  return readForBuild("sitemap", readSitemap, (entries) => entries.length ? undefined : "empty sitemap")
}

async function readSitemap(): Promise<MetadataRoute.Sitemap> {
  const markets = await getRegionalMarkets(3600)
  const countries = Array.from(markets.keys())
  const [categories, posts] = await Promise.all([listIndexableCategories(), allPublishedBlogPosts()])
  const entries = new Map<string, MetadataRoute.Sitemap[number]>()
  function add(segments: string[], equivalents: string[], lastModified?: string) {
    for (const countryCode of equivalents) {
      const { canonical: url, languages } = regionalAlternates({ countryCode, segments }, equivalents)
      entries.set(url, { url, alternates: { languages }, ...(lastModified ? { lastModified } : {}) })
    }
  }
  add([], countries)
  add(["store"], countries)
  add(["blog"], countries)
  // These existing public pages already declare regional canonicals and are
  // linked from the storefront, but were missing from sitemap discovery.
  // Keep transactional, account and unverified consultation routes excluded.
  for (const route of [
    "about", "contact", "faq", "how-to-order", "privacy-policy", "refund-policy",
    "shipping-policy", "terms-of-service",
  ]) add([route], countries)
  for (const post of posts) add(["blog", post.slug], countries, post.updated_at)
  const products = new Map<string, string[]>()
  const stocked = new Map<string, string[]>()
  const regionIds = Array.from(new Set(markets.values()))
  // A failed read throws, so an outage never publishes a sitemap without categories.
  const catalogs = await Promise.all(regionIds.map((regionId) => listIndexableProducts(regionId)))
  for (const [index, regionId] of Array.from(regionIds.entries())) {
    const regionCountries = Array.from(markets).filter(([, id]) => id === regionId).map(([country]) => country)
    const regional = catalogs[index]
    for (const { handle } of categories) if (hasCategoryProducts(regional, handle)) stocked.set(handle, [...(stocked.get(handle) || []), ...regionCountries])
    for (const product of regional) products.set(product.handle, [...(products.get(product.handle) || []), ...regionCountries])
  }
  // Categories without products are noindex and rejoin once products are assigned.
  for (const [handle, equivalents] of Array.from(stocked)) add(["categories", ...handle.split("/")], equivalents)
  for (const [handle, equivalents] of Array.from(products)) add(["products", handle], equivalents)
  return Array.from(entries.values()).sort((a, b) => a.url.localeCompare(b.url))
}
