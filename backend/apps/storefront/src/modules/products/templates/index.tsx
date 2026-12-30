import { HttpTypes } from "@medusajs/types"
import { Suspense } from "react"
import Link from "next/link"
import ProductActions from "@modules/products/components/product-actions"
import ProductTabs from "@modules/products/components/product-tabs"
import ProductReviews from "@modules/products/components/product-reviews/ProductReviews"
import RelatedProductsSection from "@modules/products/components/related-products/section"
import { getInitialRelatedProducts } from "@modules/products/components/related-products/initial"
import ProductGallery from "@modules/products/components/product-gallery"
import ProductServicePanel from "@modules/products/components/product-service-panel"
import { verifiedBrand } from "@lib/util/catalog-discovery"
import { listCartPaymentMethods } from "@lib/data/payment"
import { paymentInfoMap } from "@lib/constants"
import { getProductReviews } from "@lib/data/product-reviews"
import { categoryPath } from "@lib/util/category-path"
import { getProductIntro } from "@lib/util/product-seo"

type Props = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
  images?: { id?: string; url: string }[]
}

export default async function ProductTemplate({
  product,
  region,
  countryCode,
  images = [],
}: Props) {
  const gallery = images.length
    ? images
    : product.images?.length
    ? product.images
    : product.thumbnail
    ? [{ url: product.thumbnail }]
    : []
  const brand = verifiedBrand(product)
  const intro = product.subtitle || getProductIntro(product.handle)
  // Start alongside the reads below, but stream the result: the product itself
  // never waits for related products.
  const relatedProducts = getInitialRelatedProducts(product, countryCode)
  const [reviewData, providers] = await Promise.all([
    getProductReviews(product.id),
    listCartPaymentMethods(region.id),
  ])
  const completeRatings =
    reviewData &&
    reviewData.count > 0 &&
    reviewData.count === reviewData.testimonials.length
      ? reviewData.testimonials.reduce(
          (sum, review) => sum + review.rating,
          0
        ) / reviewData.count
      : undefined
  const paymentMethods = Array.from(
    new Set(
      (providers || [])
        .map((provider) => paymentInfoMap[provider.id]?.title)
        .filter((title): title is string => !!title)
    )
  )
  return (
    <div className="mx-auto w-full max-w-[1680px] px-4 pb-8 pt-5 text-[#2b2724] sm:px-6 lg:px-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-7 flex flex-wrap items-center gap-2 text-[11px] text-[#8a7e73]"
      >
        <Link href={`/${countryCode}`}>Home</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${countryCode}/store`}>The collection</Link>
        <span aria-hidden="true">/</span>
        <span className="break-words">{product.title}</span>
      </nav>
      <div
        data-testid="product-main-grid"
        className="grid grid-cols-1 items-start gap-7 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,40fr)_minmax(0,35fr)_minmax(0,25fr)] xl:gap-8"
      >
        <ProductGallery
          key={product.id}
          productId={product.id}
          title={product.title}
          images={gallery}
        />
        <section
          aria-label="Product and purchase"
          className="min-w-0 space-y-5"
        >
          <div>
            {brand && (
              <Link
                href={`/${countryCode}/store?brand=${encodeURIComponent(
                  brand
                )}`}
                rel="nofollow"
                className="mb-3 inline-block text-[11px] uppercase tracking-[0.22em] text-[#96745c] underline-offset-4 hover:underline"
              >
                {brand}
              </Link>
            )}
            <h1 className="break-words font-serif text-3xl font-normal leading-[1.2] tracking-tight sm:text-4xl xl:text-[36px]">
              {product.title}
            </h1>
            {intro && (
              <p className="mt-3 text-sm leading-6 text-[#6d655f]">
                {intro}
              </p>
            )}
          </div>
          {!!product.categories?.length && (
            <div className="flex flex-wrap gap-2">
              {product.categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/${countryCode}${categoryPath(category.handle)}`}
                  className="border border-[#e5dfd8] bg-[#f8f5f0] px-3 py-1.5 text-[11px] text-[#6d655f]"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
          {!!product.tags?.length && (
            <div className="flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <Link
                  key={tag.id}
                  href={`/${countryCode}/search?q=${encodeURIComponent(
                    tag.value
                  )}`}
                  className="border border-[#e5dfd8] px-3 py-1.5 text-[11px] text-[#6d655f]"
                >
                  {tag.value}
                </Link>
              ))}
            </div>
          )}
          <a
            href="#customer-reviews"
            className="inline-block text-xs text-[#6f513b] underline underline-offset-4"
          >
            {completeRatings !== undefined &&
              `${completeRatings.toFixed(1)} / 5 - `}
            {reviewData?.count
              ? `${reviewData.count} customer ${
                  reviewData.count === 1 ? "review" : "reviews"
                }`
              : "Read customer reviews"}
          </a>
          <div className="border-t border-[#e5dfd8] pt-5">
            <ProductActions
              key={`${countryCode}:${product.id}`}
              product={product}
              region={region}
            />
          </div>
          <p className="text-[11px] leading-5 text-[#8a7e73]">
            A considered addition to your everyday routine.
          </p>
        </section>
        <ProductServicePanel
          countryCode={countryCode}
          handle={product.handle || ""}
          paymentMethods={paymentMethods}
        />
      </div>
      <div className="mt-12 lg:mt-16">
        <ProductTabs product={product} />
      </div>
      <div id="customer-reviews" className="scroll-mt-8">
        <ProductReviews
          key={product.id}
          productId={product.id}
          initialData={reviewData}
        />
      </div>
      <Suspense
        key={`${countryCode}:${product.id}`}
        fallback={<div className="min-h-[600px]" aria-busy="true" />}
      >
        <RelatedProductsSection
          productId={product.id}
          countryCode={countryCode}
          region={region}
          products={relatedProducts}
        />
      </Suspense>
    </div>
  )
}
