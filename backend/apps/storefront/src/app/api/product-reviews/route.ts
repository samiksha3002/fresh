import { NextResponse } from "next/server"

const backend = process.env.MEDUSA_BACKEND_URL || process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
const key = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_API_KEY

export async function GET(request: Request) {
  const productId = new URL(request.url).searchParams.get("product_id")
  if (!productId || !/^prod_\w+$/.test(productId) || productId.length > 100) return NextResponse.json({ message: "Invalid product" }, { status: 400 })
  try {
    if (!backend || !key) throw new Error("Missing configuration")
    const response = await fetch(`${backend}/store/product-reviews?product_id=${encodeURIComponent(productId)}`, {
      headers: { "x-publishable-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error("Upstream unavailable")
    const data = await response.json()
    if (!Array.isArray(data.testimonials) || !Array.isArray(data.insights)) throw new Error("Invalid response")
    return NextResponse.json({
      count: data.count,
      testimonials: data.testimonials.slice(0, 7).map((review: any) => ({ id: review.id, customer_name: review.customer_name, rating: review.rating, review: review.review, created_at: review.created_at })),
      insights: data.insights.slice(0, 7).map((insight: any) => ({ id: insight.id, content: insight.content })),
    }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ message: "Unable to load reviews. Please try again." }, { status: 502 })
  }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ message: "Invalid origin" }, { status: 403 })
  if (Number(request.headers.get("content-length") || 0) > 16000) return NextResponse.json({ message: "Review is too long" }, { status: 413 })
  try {
    if (!backend || !key) throw new Error("Missing configuration")
    const text = await request.text()
    if (text.length > 16000) return NextResponse.json({ message: "Review is too long" }, { status: 413 })
    const data = JSON.parse(text)
    const response = await fetch(`${backend}/store/product-reviews`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-publishable-api-key": key },
      body: JSON.stringify({ product_id: data.product_id, customer_name: data.customer_name, customer_email: data.customer_email, rating: data.rating, review: data.review, website: data.website }),
      cache: "no-store", signal: AbortSignal.timeout(15000),
    })
    const result = await response.json()
    return NextResponse.json({ message: response.ok ? "Thank you. Your review will appear after approval." : response.status < 500 ? result.message : "Unable to submit review. Please try again." }, { status: response.status, headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ message: "Unable to submit review. Please try again." }, { status: 502 })
  }
}
