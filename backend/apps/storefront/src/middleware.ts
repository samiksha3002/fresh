import { NextRequest, NextResponse } from "next/server"

const markets = new Set(["us", "gb", "au"])
const unprefixedRoutes = new Set([
  "store", "products", "categories", "collections", "cart", "checkout",
  "account", "order", "about", "blog", "privacy-policy", "refund-policy",
  "shipping-policy", "terms-of-service", "dermatologist-consultation",
  "contact", "faq", "track-order",
])

// Retired product handles and the listing that replaced each one.
const replacedProducts = new Map([
  ["cosrx-salicylic-acid-daily-gentle-cleanser", "salicylic-acid-cleanser-cosrx"],
  ["panoxyl-4-benzoyl-peroxide-acne-creamy-wash-gentle-ph-balanced", "panoxyl-acne-creamy-wash-6-oz-30316022706"],
])

type Region = { id: string; countries: { iso_2: string }[] }

async function readCatalog(path: string) {
  const response = await fetch(
    `${process.env.MEDUSA_BACKEND_URL || "http://localhost:9000"}${path}`,
    {
      headers: {
        "x-publishable-api-key": process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }
  )
  if (!response.ok) throw new Error("Store catalog unavailable")
  return response.json()
}

function unavailable() {
  return new NextResponse("Store temporarily unavailable", {
    status: 503,
    headers: { "Cache-Control": "no-store", "Retry-After": "60" },
  })
}

function missing() {
  return new NextResponse("Not Found", {
    status: 404,
    headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" },
  })
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (
    pathname === "/indexnow-key.txt" || pathname === "/robots.txt" || pathname === "/sitemap.xml" ||
    /\.(png|svg|jpg|jpeg|gif|webp|ico|avif|woff2?|ttf|css|js|map)$/i.test(pathname) ||
    pathname.startsWith("/api") || pathname.startsWith("/_next")
  ) return NextResponse.next()

  const segments = pathname.split("/").filter(Boolean)
  const first = segments[0]?.toLowerCase()
  const explicitMarket = first && markets.has(first) ? first : null
  const countrySegment = first && /^[a-z]{2}$/.test(first)

  if (!explicitMarket) {
    if (first && !countrySegment && !unprefixedRoutes.has(first)) return missing()
    const detected = request.headers.get("x-vercel-ip-country")?.toLowerCase()
    // /uk is the common spelling of the GB market. Other unsupported prefixes
    // and unsupported visitor countries use US.
    const country = countrySegment ? (first === "uk" ? "gb" : "us") : detected && markets.has(detected) ? detected : "us"
    const url = request.nextUrl.clone()
    const suffix = countrySegment ? segments.slice(1).join("/") : segments.join("/")
    url.pathname = `/${country}${suffix ? `/${suffix}` : ""}`
    // A two-letter prefix always maps to the same market, so it can be permanent.
    // Routes without a prefix depend on visitor location and must stay temporary.
    return NextResponse.redirect(url, countrySegment ? 308 : 307)
  }

  // Resolve known legacy handles before the publication lookup rejects them.
  const replacement = segments[1] === "products" && segments.length === 3
    ? replacedProducts.get(segments[2]) : undefined
  if (replacement) {
    const url = request.nextUrl.clone()
    url.pathname = `/${explicitMarket}/products/${replacement}`
    return NextResponse.redirect(url, 308)
  }

  // Check before Next starts streaming. Only an authoritative empty Store API
  // result means missing/unpublished; network, auth and backend errors are 503.
  if (segments[1] === "products" && segments.length === 3) {
    try {
      const { regions } = await readCatalog("/store/regions")
      if (!Array.isArray(regions)) return unavailable()
      const region = (regions as Region[]).find((entry) =>
        entry.countries?.some((country) => country.iso_2.toLowerCase() === explicitMarket)
      )
      if (!region?.id) return unavailable()
      const query = new URLSearchParams({
        region_id: region.id, handle: decodeURIComponent(segments[2]),
        limit: "1", fields: "id",
      })
      const result = await readCatalog(`/store/products?${query}`)
      if (!Array.isArray(result.products) || typeof result.count !== "number") return unavailable()
      if (!result.products.length && result.count === 0) return missing()
      if (!result.products.length) return unavailable()
    } catch {
      return unavailable()
    }
  }

  const response = NextResponse.next()
  if (!request.cookies.get("_medusa_cache_id")) {
    response.cookies.set("_medusa_cache_id", crypto.randomUUID(), {
      maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax",
      secure: process.env.NODE_ENV === "production", path: "/",
    })
  }
  return response
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|images|assets|png|svg|jpg|jpeg|gif|webp).*)",
  ],
}
