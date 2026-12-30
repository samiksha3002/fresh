import { Suspense } from "react"

import SkeletonProductGrid from "@modules/skeletons/templates/skeleton-product-grid"
import RefinementList from "@modules/store/components/refinement-list"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"

import PaginatedProducts from "./paginated-products"
import type { CatalogPage } from "@lib/data/catalog-page"
import { listIndexableCategories } from "@lib/data/regional-indexing"
import { listPopulatedCategories } from "@lib/data/populated-categories"
import { categoryPath } from "@lib/util/category-path"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const StoreTemplate = async ({
  sortBy,
  page,
  countryCode,
  listing,
  label = "All products",
}: {
  sortBy?: SortOptions
  page?: string
  countryCode: string
  listing?: CatalogPage
  label?: string
}) => {
  const [allCategories, populated] = await Promise.all([
    listIndexableCategories(),
    listPopulatedCategories(countryCode),
  ])
  const categories = allCategories.filter(
    ({ handle }) => !populated || populated.includes(handle)
  )
  const pageNumber = page ? parseInt(page) : 1
  const sort = sortBy || "created_at"

  return (
    <div
      className="py-6 content-container max-w-7xl"
      data-testid="category-container"
    >
      <div className="w-full">
        <div className="mb-8 text-2xl-semi">
          <h1 data-testid="store-page-title">{label}</h1>
        </div>
        <nav aria-label="Shop by category" className="mb-8">
          <h2 className="mb-3 text-lg">Shop by category</h2>
          <ul className="flex flex-wrap gap-3">
            {categories.map((category) => (
              <li key={category.handle}>
                <LocalizedClientLink
                  href={categoryPath(category.handle)}
                  className="text-sm underline"
                >
                  {category.name || category.handle}
                </LocalizedClientLink>
              </li>
            ))}
          </ul>
        </nav>
        <RefinementList sortBy={sort} />
        <Suspense fallback={<SkeletonProductGrid />}>
          {listing?.count === 0 && label !== "All products" ? (
            <p role="status">No products match this selection.</p>
          ) : (
            <PaginatedProducts
              sortBy={sort}
              page={pageNumber}
              countryCode={countryCode}
              listing={listing}
            />
          )}
        </Suspense>
      </div>
    </div>
  )
}

export default StoreTemplate
