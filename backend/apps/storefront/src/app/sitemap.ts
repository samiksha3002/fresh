import type { MetadataRoute } from "next"
import { allPublishedBlogPosts } from "@lib/data/blog"
import { getRegionalMarkets, listIndexableCategories, listIndexableProducts } from "@lib/data/regional-indexing"
import { regionalAlternates } from "@lib/util/regional-alternates"

export const dynamic = "force-dynamic"
export const revalidate = 0

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const markets = await getRegionalMarkets()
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
    "about", "contact", "faq", "privacy-policy", "refund-policy",
    "shipping-policy", "terms-of-service",
  ]) add([route], countries)
  for (const post of posts) add(["blog", post.slug], countries, post.updated_at)
  for (const category of categories) add(["categories", ...category.handle.split("/")], countries)
  const products = new Map<string, string[]>()
  for (const regionId of Array.from(new Set(markets.values()))) {
    const regionCountries = Array.from(markets).filter(([, id]) => id === regionId).map(([country]) => country)
    for (const product of await listIndexableProducts(regionId)) products.set(product.handle, [...(products.get(product.handle) || []), ...regionCountries])
  }
  for (const [handle, equivalents] of Array.from(products)) add(["products", handle], equivalents)
  return Array.from(entries.values()).sort((a, b) => a.url.localeCompare(b.url))
}
