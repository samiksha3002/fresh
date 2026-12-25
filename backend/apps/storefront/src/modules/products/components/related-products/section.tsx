import { HttpTypes } from "@medusajs/types"
import ContinuousRelatedProducts from "./continuous"

export default async function RelatedProductsSection({ products, ...props }: {
  products: Promise<HttpTypes.StoreProduct[]>
  productId: string
  countryCode: string
  region: HttpTypes.StoreRegion
}) {
  return <ContinuousRelatedProducts {...props} initialItems={await products} />
}
