import { regionalAlternates } from "@lib/util/regional-alternates"
import { getRegionalCountries, listIndexableCategories } from "@lib/data/regional-indexing"
import { getCatalogPage } from "@lib/data/catalog-page"
import { storeCategoryRedirect } from "@lib/util/store-category-redirect"
import { redirect } from "next/navigation"
import { Metadata } from "next"
import { CanonicalSearchParams } from "@lib/util/canonical-url"

import { SortOptions } from "@modules/store/components/refinement-list/sort-products"
import StoreTemplate from "@modules/store/templates"

export async function generateMetadata(props: Params): Promise<Metadata> {
  const [{ countryCode }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  if (searchParams.category !== undefined || searchParams.concern !== undefined) {
    const destination = storeCategoryRedirect(countryCode, searchParams, await listIndexableCategories())
    if (destination) redirect(destination)
  }
  const [countries] = await Promise.all([
    getRegionalCountries(),
    getCatalogPage(countryCode, searchParams.page, searchParams.sortBy),
    listIndexableCategories(),
  ])
  return {
    title: "Store | Kovea Touch",
    description: "Explore all of our products.",
    // Unsupported legacy filters render the same all-products list. Keep them
    // crawlable, but do not offer these duplicate query URLs for indexing.
    ...((searchParams.category !== undefined || searchParams.concern !== undefined)
      ? { robots: { index: false, follow: true } } : {}),
    alternates: regionalAlternates({
        countryCode,
        segments: ["store"],
        searchParams,
      }, countries),
  }
}

type Params = {
  searchParams: Promise<
    CanonicalSearchParams & {
      sortBy?: SortOptions
      page?: string
    }
  >
  params: Promise<{
    countryCode: string
  }>
}

export default async function StorePage(props: Params) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { sortBy, page } = searchParams
  if (searchParams.category !== undefined || searchParams.concern !== undefined) {
    const destination = storeCategoryRedirect(params.countryCode, searchParams, await listIndexableCategories())
    if (destination) redirect(destination)
  }
  const listing = await getCatalogPage(params.countryCode, page, sortBy)

  return (
    <StoreTemplate
      sortBy={sortBy}
      page={page}
      countryCode={params.countryCode}
      listing={listing}
    />
  )
}
