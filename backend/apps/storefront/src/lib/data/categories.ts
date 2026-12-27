import { sdk } from "@lib/config"
import { HttpTypes } from "@medusajs/types"
import { getCacheOptions } from "./cookies"

type PublicCategory = HttpTypes.StoreProductCategory & {
  is_active?: boolean
  is_internal?: boolean
}

export const listCategories = async (query?: Record<string, any>) => {
  const next = {
    ...(await getCacheOptions("categories")),
    revalidate: 300,
  }

  const limit = query?.limit || 100

  return sdk.client
    .fetch<{ product_categories: PublicCategory[] }>(
      "/store/product-categories",
      {
        query: {
          fields:
            "*category_children, *products, *parent_category, *parent_category.parent_category",
          limit,
          ...query,
        },
        next,
        cache: "force-cache",
      }
    )
    .then(({ product_categories }) => product_categories)
}

export const getCategoryByHandle = async (categoryHandle: string[]) => {
  const handle = categoryHandle.join("/")
  const next = {
    ...(await getCacheOptions("categories")),
    revalidate: 60,
  }

  const findCategory = async (candidate: string) => {
    const { product_categories } = await sdk.client.fetch<HttpTypes.StoreProductCategoryListResponse>(
      "/store/product-categories",
      {
        query: {
          fields: "id,name,handle,description,*category_children,*parent_category",
          handle: candidate,
        },
        next,
        cache: "force-cache",
      }
    )
    return product_categories[0] ?? null
  }

  // Prefer exact handles, including literal percent characters. Next can retain
  // escaped delimiters in catch-all params; decode once only after an empty read.
  const category = await findCategory(handle)
  if (category) return category
  let decoded: string
  try {
    decoded = decodeURIComponent(handle)
  } catch {
    return null
  }
  return decoded === handle ? null : findCategory(decoded)
}
