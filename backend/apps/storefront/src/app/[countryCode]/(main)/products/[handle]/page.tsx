import { buildCountries, handleProblem, readForBuild } from "@lib/data/build-catalog"
import { breadcrumbs } from "@lib/util/structured-data"
import { regionalAlternates } from "@lib/util/regional-alternates"
import { getProductSeo } from "@lib/util/product-seo"
import { productMarketCountries } from "@lib/util/product-market-countries"
import { buildCanonicalUrl } from "@lib/util/canonical-url"
import { productJsonLd, serializeProductJsonLd } from "@lib/util/product-jsonld"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import { Metadata } from "next"
import { CanonicalSearchParams } from "@lib/util/canonical-url"
import { notFound } from "next/navigation"
import { listProducts } from "@lib/data/products"
import { getRegion } from "@lib/data/regions"
import ProductTemplate from "@modules/products/templates"
import { HttpTypes } from "@medusajs/types"
import { cache } from "react"

// Share the regional product read between metadata and rendering in this request.
const getPageProduct = cache(async (countryCode: string, handle: string) => listProducts({
  countryCode,
  queryParams: {
    handle,
    fields: "id,title,handle,status,description,subtitle,thumbnail,metadata,material,origin_country,weight,length,width,height,*type,*categories,*tags,*options,*variants,*variants.calculated_price,+variants.inventory_quantity,*variants.images,images",
  },
}))

type Props = {
  params: Promise<{ countryCode: string; handle: string }>
  searchParams: Promise<CanonicalSearchParams & { v_id?: string }>
}

/**
 * Pre-generate static paths for popular products
 */
export async function generateStaticParams() {
  const countries = await buildCountries()

  // Parallelize product fetches for speed
  const params = await Promise.all(
    countries.map(async (countryCode) => {
      const { response } = await readForBuild(
        `product (${countryCode})`,
        () => listProducts({ countryCode, queryParams: { limit: 100, fields: "handle" } }),
        ({ response: { products, count } }) =>
          handleProblem(products) ||
          (products.length < Math.min(count, 100)
            ? `${products.length} of ${Math.min(count, 100)} products`
            : undefined)
      )
      return response.products.map(({ handle }) => ({ countryCode, handle }))
    })
  )

  return params.flat()
}

/**
 * Helper: get images for selected variant
 */
function getImagesForVariant(
  product: HttpTypes.StoreProduct,
  selectedVariantId?: string
) {
  if (!selectedVariantId || !product.variants) {
    return product.images || []
  }

  const variant = product.variants.find(
    (v) => v.id === selectedVariantId
  )

  if (!variant || !variant.images?.length) {
    return product.images || []
  }

  const imageIdsMap = new Map(
    variant.images.map((i) => [i.id, true])
  )

  return (product.images || []).filter((i) =>
    imageIdsMap.has(i.id)
  )
}

/**
 * Metadata for SEO
 */
export async function generateMetadata(
  props: Props
): Promise<Metadata> {
  const params = await props.params
  const { handle } = params
  const searchParams = await props.searchParams

  // Parallelize region + product fetch
  const [region, productResponse, countries] = await Promise.all([
    getRegion(params.countryCode),
    getPageProduct(params.countryCode, handle),
    getRegionalCountries(),
  ])

  if (!region) {
    notFound()
  }

  const product = productResponse.response.products[0]

  if (!product) {
    notFound()
  }

  const eligibleCountries = productMarketCountries(product.metadata, countries)
  if (product.status !== "published" || !eligibleCountries.includes(params.countryCode)) notFound()
  const alternates = regionalAlternates({
    countryCode: params.countryCode,
    segments: ["products", handle],
    searchParams,
    equivalentProductVariants: true,
  }, eligibleCountries)
  const canonical = alternates.canonical
  const seo = getProductSeo(handle, params.countryCode, product.title, product.description, product.metadata)
  return {
    title: seo.title,
    description: seo.description,
    alternates,
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: canonical,
      images: product.thumbnail ? [product.thumbnail] : [],
    },
  }
}

/**
 * Product page
 */
export default async function ProductPage(
  props: Props
) {
  const params = await props.params
  const searchParams = await props.searchParams

  // Parallelize region + product fetch
  const [region, productResponse] = await Promise.all([
    getRegion(params.countryCode),
    getPageProduct(params.countryCode, params.handle),
  ])

  if (!region) {
    notFound()
  }

  const pricedProduct = productResponse.response.products[0]

  if (!pricedProduct) {
    notFound()
  }

  const selectedVariantId = searchParams.v_id

  const images = getImagesForVariant(
    pricedProduct,
    selectedVariantId
  )

  const structuredData = productJsonLd(pricedProduct, params.countryCode, buildCanonicalUrl({
    countryCode: params.countryCode, segments: ["products", params.handle],
    searchParams, equivalentProductVariants: true,
  }))

  return (
    <>
    {structuredData && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd({ ...structuredData, description: getProductSeo(params.handle, params.countryCode, pricedProduct.title, pricedProduct.description).description }) }} />}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeProductJsonLd(breadcrumbs(params.countryCode, [{ name: "Store", segments: ["store"] }, { name: pricedProduct.title, segments: ["products", params.handle] }])) }} />
    <ProductTemplate
      product={pricedProduct}
      region={region}
      countryCode={params.countryCode}
      images={images}
    />
    </>
  )
}
