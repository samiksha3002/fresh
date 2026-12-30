import { NextResponse } from "next/server"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ||
  process.env.MEDUSA_BACKEND_URL

const PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

// Reviews that name another company. They stay stored in the admin panel.
const notOurs = new Set(["01M3504FM3ZWTTS5HPPMRAG7CQ"])

export async function GET(request?: Request) {
  try {
    if (!BACKEND_URL) {
      return NextResponse.json(
        { error: "Medusa backend URL is missing" },
        { status: 500 }
      )
    }

    if (!PUBLISHABLE_KEY) {
      return NextResponse.json(
        { error: "Medusa publishable API key is missing" },
        { status: 500 }
      )
    }

    const productId = request ? new URL(request.url).searchParams.get("product_id") : null
    const query = productId ? `?product_id=${encodeURIComponent(productId)}` : ""
    const response = await fetch(
      `${BACKEND_URL}/store/testimonials${query}`,
      {
        method: "GET",
        headers: {
          "x-publishable-api-key": PUBLISHABLE_KEY,
        },
        cache: "no-store",
      }
    )

    const data = await response.json()

    const headers = { "Cache-Control": "no-store" }
    if (!response.ok || !Array.isArray(data?.testimonials)) {
      return NextResponse.json(
        { error: "Failed to load testimonials" },
        { status: 502, headers }
      )
    }

    // Keep this boundary safe even when an upstream backend returns full records.
    const testimonials = data.testimonials.filter((testimonial: any) => !notOurs.has(testimonial.id)).map((testimonial: any) => ({
      id: testimonial.id,
      customer_name: testimonial.customer_name,
      rating: testimonial.rating,
      review: testimonial.review,
      avatar: testimonial.avatar,
      product_id: testimonial.product_id,
      created_at: testimonial.created_at,
    }))

    return NextResponse.json({ testimonials }, { headers })
  } catch {
    return NextResponse.json(
      {
        error: "Failed to load testimonials",
      },
      { status: 500 }
    )
  }
}
