import "server-only"
import { sdk } from "@lib/config"

export type ProductReviewData = {
  count: number
  testimonials: {
    id: string
    customer_name: string
    rating: number
    review: string
    created_at?: string
  }[]
  insights: { id: string; content: string }[]
}

export async function getProductReviews(
  productId: string
): Promise<ProductReviewData | undefined> {
  try {
    const data = await sdk.client.fetch<ProductReviewData>(
      "/store/product-reviews",
      {
        query: { product_id: productId },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    )
    if (!Array.isArray(data.testimonials) || !Array.isArray(data.insights))
      return undefined
    return {
      count: data.count,
      testimonials: data.testimonials,
      insights: data.insights,
    }
  } catch {
    return undefined
  }
}
