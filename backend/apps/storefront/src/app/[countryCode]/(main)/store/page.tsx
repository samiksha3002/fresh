import { marketName } from "@lib/util/market-name"
import { regionalAlternates } from "@lib/util/regional-alternates"
import {
  getRegionalCountries,
  listIndexableCategories,
} from "@lib/data/regional-indexing"
import { getStoreCatalogPage } from "@lib/data/store-filters"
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
  if (
    searchParams.brand === undefined &&
    searchParams.edit === undefined &&
    (searchParams.category !== undefined || searchParams.concern !== undefined)
  ) {
    const destination = storeCategoryRedirect(
      countryCode,
      searchParams,
      await listIndexableCategories()
    )
    if (destination) redirect(destination)
  }
  const [countries, listing] = await Promise.all([
    getRegionalCountries(),
    getStoreCatalogPage(
      countryCode,
      searchParams.page,
      searchParams.sortBy,
      searchParams.category,
      searchParams.concern,
      searchParams.brand,
      searchParams.edit
    ),
    listIndexableCategories(),
  ])
  return {
    title: `Shop All Products${listing.page > 1 ? ` – Page ${listing.page}` : ""} | ${marketName(countryCode)}`,
    description: `Browse all skincare, hair care and body care at ${marketName(countryCode)}. Compare products, sizes and current prices.`,
    // Preserve the intentional exclusion of legacy query-filter URLs.
    ...(searchParams.category !== undefined ||
    searchParams.concern !== undefined ||
    searchParams.brand !== undefined ||
    searchParams.edit !== undefined
      ? { robots: { index: false, follow: true } }
      : {}),
    alternates: regionalAlternates(
      {
        countryCode,
        segments: ["store"],
        searchParams,
      },
      countries
    ),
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
  const params = await props.params
  const searchParams = await props.searchParams
  const { sortBy, page } = searchParams
  if (
    searchParams.brand === undefined &&
    searchParams.edit === undefined &&
    (searchParams.category !== undefined || searchParams.concern !== undefined)
  ) {
    const destination = storeCategoryRedirect(
      params.countryCode,
      searchParams,
      await listIndexableCategories()
    )
    if (destination) redirect(destination)
  }
  const listing = await getStoreCatalogPage(
    params.countryCode,
    page,
    sortBy,
    searchParams.category,
    searchParams.concern,
    searchParams.brand,
    searchParams.edit
  )

  return (
    <StoreTemplate
      sortBy={sortBy}
      page={page}
      countryCode={params.countryCode}
      listing={listing}
      label={"label" in listing ? listing.label : undefined}
    />
  )
}
