import { regionalAlternates } from "@lib/util/regional-alternates"
import { getCategoryCountries } from "@lib/data/regional-indexing"
import { getCatalogPage } from "@lib/data/catalog-page"
// Target path in your repo:
// backend/apps/storefront/src/app/[countryCode]/(main)/categories/[...category]/page.tsx

import { Metadata } from "next"
import { notFound } from "next/navigation"
import { CanonicalSearchParams } from "@lib/util/canonical-url"

import { getCategoryByHandle, listCategories } from "@lib/data/categories"
import { listRegions } from "@lib/data/regions"
import { StoreRegion } from "@medusajs/types"
import CategoryTemplate from "@modules/categories/templates"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"

type Props = {
  params: Promise<{ category: string[]; countryCode: string }>
  searchParams: Promise<CanonicalSearchParams & {
    sortBy?: SortOptions
    page?: string
  }>
}

const categoryDescriptions: Record<string, string> = {
  "kp-&-strawberry-legs": "Explore body skincare for rough texture, KP and strawberry legs. Browse targeted body care and find products for your everyday routine at Kovea Touch.",
  "lip-&-eye-care": "Explore lip and eye care at Kovea Touch, including products for hydration and everyday care around the lips and delicate eye area.",
}

export async function generateStaticParams() {
  try {
    const product_categories = await listCategories()

    if (!product_categories) {
      return []
    }

    const countryCodes = await listRegions().then((regions: StoreRegion[]) =>
      regions?.map((r) => r.countries?.map((c) => c.iso_2)).flat()
    )

    const categoryHandles = product_categories.map(
      (category: any) => category.handle
    )

    const staticParams = countryCodes
      ?.map((countryCode: string | undefined) =>
        categoryHandles.map((handle: any) => ({
          countryCode,
          category: handle.split("/"),
        }))
      )
      .flat()

    return staticParams ?? []
  } catch (error) {
    // The Medusa backend wasn't reachable at build time (wrong/missing
    // NEXT_PUBLIC_MEDUSA_BACKEND_URL, or the server was down/still deploying).
    // Skip static generation for this route instead of failing the whole
    // build — every category page will simply be rendered on-demand
    // at request time (dynamicParams defaults to true).
    console.warn(
      "generateStaticParams (categories) skipped — could not reach Medusa backend at build time:",
      error
    )
    return []
  }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const searchParams = await props.searchParams
  const productCategory = await getCategoryByHandle(params.category)
  if (!productCategory) notFound()

  const [countries, listing] = await Promise.all([
    getCategoryCountries(productCategory.handle),
    getCatalogPage(params.countryCode, searchParams.page, searchParams.sortBy, productCategory.id),
  ])
  if (!countries.includes(params.countryCode)) notFound()

  const title = `${productCategory.name}${listing.page > 1 ? ` – Page ${listing.page}` : ""} | Kovea Touch`

  const description = categoryDescriptions[productCategory.handle] ?? productCategory.description ?? `${productCategory.name} | Kovea Touch category.`

  return {
    title,
    description,
    // Uses the same live count as the visible listing. A failed read throws
    // instead of reaching here, so an outage is never treated as empty.
    ...(listing.count === 0 ? { robots: { index: false, follow: true } } : {}),
    alternates: regionalAlternates({
        countryCode: params.countryCode,
        segments: ["categories", ...productCategory.handle.split("/")],
        searchParams,
      }, countries),
  }
}

export default async function CategoryPage(props: Props) {
  const searchParams = await props.searchParams
  const params = await props.params
  const { sortBy, page } = searchParams

  const productCategory = await getCategoryByHandle(params.category)

  if (!productCategory) {
    notFound()
  }

  const listing = await getCatalogPage(params.countryCode, page, sortBy, productCategory.id)

  return (
    <CategoryTemplate
      category={productCategory}
      sortBy={sortBy}
      page={page}
      countryCode={params.countryCode}
      listing={listing}
    />
  )
}
