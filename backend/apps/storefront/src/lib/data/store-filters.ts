import "server-only"
import {
  brandKey,
  verifiedBrand,
  inKBeautyEdit,
} from "@lib/util/catalog-discovery"
import { getDiscoveryCatalog } from "./discovery"
import { cache } from "react"
import { notFound } from "next/navigation"
import { catalogPageNumber, getCatalogPage } from "./catalog-page"
import { getRegion } from "./regions"
import { listIndexableCategories } from "./regional-indexing"
import { needsStoreFiltering, storeFilter } from "@lib/util/store-filters"
import { sortProducts } from "@lib/util/sort-products"
import type { SortOptions } from "@modules/store/components/refinement-list/sort-products"

export const getStoreCatalogPage = cache(
  async (
    country: string,
    pageValue?: string,
    sortBy: SortOptions = "created_at",
    category?: string | string[],
    concern?: string | string[],
    brand?: string | string[],
    edit?: string | string[]
  ) => {
    if (
      brand === undefined &&
      edit === undefined &&
      !needsStoreFiltering(category, concern)
    )
      return getCatalogPage(country, pageValue, sortBy)
    const page = catalogPageNumber(pageValue)
    const [region, categories] = await Promise.all([
      getRegion(country),
      listIndexableCategories(),
    ])
    if (!region) notFound()
    const filters = [
      storeFilter(category, categories),
      storeFilter(concern, categories),
    ]
    const catalog = await getDiscoveryCatalog(country)
    const validBrand = typeof brand === "string" && brand.trim().length > 0
    const products = catalog.filter(
      (product) =>
        filters.every((filter) => filter.matches(product)) &&
        (brand === undefined ||
          (validBrand &&
            brandKey(verifiedBrand(product)) === brandKey(brand as string))) &&
        (edit === undefined || (edit === "k-beauty" && inKBeautyEdit(product)))
    )
    const selectedBrand = validBrand
      ? verifiedBrand(products[0] || { metadata: {} })
      : ""
    // Filter the entire regional catalog before sorting, counting or slicing.
    const count = products.length
    const totalPages = Math.max(1, Math.ceil(count / 12))
    if (page > totalPages) notFound()
    return {
      region,
      count,
      totalPages,
      page,
      products: sortProducts(products, sortBy).slice(
        (page - 1) * 12,
        page * 12
      ),
      label:
        [
          ...filters.map((filter) => filter.label),
          brand !== undefined ? selectedBrand || "Brand selection" : "",
          edit !== undefined ? "K-Beauty" : "",
        ]
          .filter(Boolean)
          .join(" · ") || "All products",
    }
  }
)

// Most sunscreens are filed under a skin concern, not under "Sunscreens". That
// category also lists every product whose own name says it is a sunscreen.
export const getCategoryListing = (
  country: string,
  page: string | undefined,
  sortBy: SortOptions | undefined,
  category: { id: string; handle: string }
) =>
  category.handle === "sunscreens"
    ? getStoreCatalogPage(country, page, sortBy, category.handle)
    : getCatalogPage(country, page, sortBy, category.id)
