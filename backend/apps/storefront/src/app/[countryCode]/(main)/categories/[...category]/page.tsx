import { buildCountries, handleProblem, readForBuild } from "@lib/data/build-catalog"
import { marketName } from "@lib/util/market-name"
import { breadcrumbs } from "@lib/util/structured-data"
import { serializeProductJsonLd } from "@lib/util/product-jsonld"
import { regionalAlternates } from "@lib/util/regional-alternates"
import { getCategoryCountries } from "@lib/data/regional-indexing"
import { getCatalogPage } from "@lib/data/catalog-page"
// Target path in your repo:
// backend/apps/storefront/src/app/[countryCode]/(main)/categories/[...category]/page.tsx

import { Metadata } from "next"
import { notFound } from "next/navigation"
import { CanonicalSearchParams } from "@lib/util/canonical-url"

import { getCategoryByHandle, listCategories } from "@lib/data/categories"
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
  const [countries, categories] = await Promise.all([
    buildCountries(),
    readForBuild("category", () => listCategories(), (rows) => handleProblem(rows)),
  ])

  return countries.flatMap((countryCode) =>
    categories.map(({ handle }) => ({ countryCode, category: handle.split("/") }))
  )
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

  const title = `${productCategory.name}${listing.page > 1 ? ` – Page ${listing.page}` : ""} | ${marketName(params.countryCode)}`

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
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd(breadcrumbs(params.countryCode, [{ name: "Store", segments: ["store"] }, { name: productCategory.name, segments: ["categories", ...productCategory.handle.split("/")] }])) }} />
      <CategoryTemplate
        category={productCategory}
        sortBy={sortBy}
        page={page}
        countryCode={params.countryCode}
        listing={listing}
      />
    </>
  )
}
