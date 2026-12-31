import { buildCountries, handleProblem, readForBuild } from "@lib/data/build-catalog"
import { marketName } from "@lib/util/market-name"
import { breadcrumbs } from "@lib/util/structured-data"
import { serializeProductJsonLd } from "@lib/util/product-jsonld"
import { regionalAlternates } from "@lib/util/regional-alternates"
import { getCategoryCountries } from "@lib/data/regional-indexing"
import { getCategoryListing } from "@lib/data/store-filters"
// Target path in your repo:
// backend/apps/storefront/src/app/[countryCode]/(main)/categories/[...category]/page.tsx

import { Metadata } from "next"
import { notFound } from "next/navigation"
import { CanonicalSearchParams } from "@lib/util/canonical-url"

import { getCategoryByHandle, listCategories } from "@lib/data/categories"
import CategoryTemplate from "@modules/categories/templates"
import CategoryQuestions from "@modules/categories/components/questions"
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

// For categories saved without a description. Shown on the page and in search,
// so they only say what each category holds, never what a product will do.
const missingDescriptions: Record<string, string> = {
  "body-care": "Body care for everyday use, including body lotions and body oils for normal to dry skin. Compare sizes and prices, and choose what suits your routine.",
  "brightening-uneven-tone": "Skincare chosen for dull or uneven-looking skin tone, including creams and toner pads. Check each product page for ingredients and directions.",
  "cleansers-body-washes": "Face washes, cleansing oils, cleansing balms and body washes. Use an oil or balm first to remove sunscreen and makeup, then a water-based cleanser.",
  "deodorants-underarm-care": "Underarm care, including roll-ons made with exfoliating acids such as AHA and BHA. Check each product page for directions before you start.",
  "exfoliants": "Exfoliating skincare, including AHA and BHA treatments and peeling pads. Start slowly, follow the directions on the pack and wear sunscreen in the daytime.",
  "facial-oils": "Facial oils, including rose hip seed oil and blended treatment oils. Oils are usually applied in the last steps of a routine, after water-based products.",
  "masks-patches": "Face masks and patches, including overnight sleeping masks and wash-off clay masks. Check each product page for how long to leave it on and how often to use it.",
  "moisturizers-general": "Face and body moisturizers, from light lotions to rich creams and ointments. Lotions feel lighter, while creams and ointments suit drier skin.",
  "serums-retinoids": "Face serums with ingredients such as vitamin C, niacinamide, peptides, alpha arbutin and retinol. Compare strengths, and add one new active at a time.",
  "sets-bundles": "Skincare sets and bundles that group products used together, such as a cleansing oil with a foam cleanser. See each page for what the set includes.",
  "supplements": "Browse the supplements available at Kovea Touch. Read the label on each product page, and ask a doctor or pharmacist before you start a new supplement.",
  "toners-essences-pads": "Toners, essences and toner pads, from hydrating formulas to exfoliating ones with AHA, BHA or PHA. Apply after cleansing and before serum.",
}
const categoryIntro = (category: { handle: string; description?: string | null }) =>
  category.description?.trim() || (Object.prototype.hasOwnProperty.call(missingDescriptions, category.handle) ? missingDescriptions[category.handle] : undefined)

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
    getCategoryListing(params.countryCode, searchParams.page, searchParams.sortBy, productCategory),
  ])
  if (!countries.includes(params.countryCode)) notFound()

  const title = `${productCategory.name}${listing.page > 1 ? ` – Page ${listing.page}` : ""} | ${marketName(params.countryCode)}`

  const description = categoryDescriptions[productCategory.handle] ?? categoryIntro(productCategory) ?? `Shop ${productCategory.name} at ${marketName(params.countryCode)}. Compare products, sizes and prices.`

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

  const listing = await getCategoryListing(params.countryCode, page, sortBy, productCategory)
  const description = categoryIntro(productCategory)

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd(breadcrumbs(params.countryCode, [{ name: "Store", segments: ["store"] }, { name: productCategory.name, segments: ["categories", ...productCategory.handle.split("/")] }])) }} />
      <CategoryTemplate
        category={productCategory.description?.trim() || !description ? productCategory : { ...productCategory, description }}
        sortBy={sortBy}
        page={page}
        countryCode={params.countryCode}
        listing={listing}
      />
      {listing.page === 1 && listing.count > 0 && <CategoryQuestions handle={productCategory.handle} />}
    </>
  )
}
