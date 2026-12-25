import { buildCountries, handleProblem, readForBuild } from "@lib/data/build-catalog"
import { Metadata } from "next"
import { buildCanonicalUrl, CanonicalSearchParams } from "@lib/util/canonical-url"
import { notFound } from "next/navigation"

import { getCollectionByHandle, listCollections } from "@lib/data/collections"
import { StoreCollection } from "@medusajs/types"
import CollectionTemplate from "@modules/collections/templates"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"

type Props = {
  params: Promise<{ handle: string; countryCode: string }>
  searchParams: Promise<
    CanonicalSearchParams & {
      page?: string
      sortBy?: SortOptions
    }
  >
}

export const PRODUCT_LIMIT = 12

export async function generateStaticParams() {
  const [countries, { collections }] = await Promise.all([
    buildCountries(),
    // A store may have no collections, so only a failed or invalid read stops the build.
    readForBuild(
      "collection",
      () => listCollections({ fields: "*products" }),
      (result) => handleProblem(result.collections, false)
    ),
  ])

  return countries.flatMap((countryCode) =>
    collections.map(({ handle }) => ({ countryCode, handle }))
  )
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const searchParams = await props.searchParams
  const collection = await getCollectionByHandle(params.handle)

  if (!collection) {
    notFound()
  }

  const metadata = {
    title: `${collection.title} | Kovea Touch`,
    description: `${collection.title} collection`,
    alternates: {
      canonical: buildCanonicalUrl({
        countryCode: params.countryCode,
        segments: ["collections", params.handle],
        searchParams,
      }),
    },
  } as Metadata

  return metadata
}

export default async function CollectionPage(props: Props) {
  const searchParams = await props.searchParams
  const params = await props.params
  const { sortBy, page } = searchParams

  const collection = await getCollectionByHandle(params.handle).then(
    (collection: StoreCollection) => collection
  )

  if (!collection) {
    notFound()
  }

  return (
    <CollectionTemplate
      collection={collection}
      page={page}
      sortBy={sortBy}
      countryCode={params.countryCode}
    />
  )
}
