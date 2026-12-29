import { NextRequest, NextResponse } from "next/server"
import { LANE_HEADER, readWithRetry, type Lane } from "@lib/util/catalog-read"
import { guestPath, isGuestPage, PERSONAL_COOKIES } from "@lib/util/guest-pages"

const markets = new Set(["us", "gb", "au"])
const unprefixedRoutes = new Set([
  "store", "products", "categories", "collections", "cart", "checkout",
  "account", "order", "about", "blog", "privacy-policy", "refund-policy",
  "shipping-policy", "terms-of-service", "dermatologist-consultation",
  "contact", "faq", "track-order",
])

// Retired product handles and the listing that replaced each one.
const replacedProducts = new Map([
  ["benzac-ac-5-gel", "benzoyl-peroxide-acne-treatment-benzac-ac-5-gel"],
  ["cosrx-salicylic-acid-daily-gentle-cleanser", "salicylic-acid-cleanser-cosrx"],
  ["panoxyl-4-benzoyl-peroxide-acne-creamy-wash-gentle-ph-balanced", "panoxyl-acne-creamy-wash-6-oz-30316022706"],
])

type Region = { id: string; countries: { iso_2: string }[] }

// Vercel needs an answer from here within 25 seconds, all reads together.
const BUDGET = 20000

async function readCatalog(path: string, deadline: number, lane: Lane) {
  return readWithRetry((signal) => readOnce(path, signal), { timeouts: [10000, 10000], deadline, lane })
}

// Pages that must never wait behind visitors who are browsing.
const essentialPages = /^\/[^/]+\/(?:cart|checkout|account|order|track-order)(?:\/|$)/

const hasPersonalCookie = (request: NextRequest) =>
  PERSONAL_COOKIES.some((name) => !!request.cookies.get(name)?.value)

// Tells the page being rendered which places its catalogue reads may use.
// Anything unmarked, such as form posts and server actions, is not held back.
function withLane(request: NextRequest, lane: Lane) {
  const headers = new Headers(request.headers)
  headers.delete(LANE_HEADER)
  if ((request.method === "GET" || request.method === "HEAD") && !essentialPages.test(request.nextUrl.pathname))
    headers.set(LANE_HEADER, lane)
  return NextResponse.next({ request: { headers } })
}

async function readOnce(path: string, signal: AbortSignal) {
  const response = await fetch(
    `${process.env.MEDUSA_BACKEND_URL || "http://localhost:9000"}${path}`,
    {
      headers: {
        "x-publishable-api-key": process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "",
      },
      cache: "no-store",
      signal,
    }
  )
  if (!response.ok) throw Object.assign(new Error("Store catalog unavailable"), { status: response.status })
  return response.json()
}

// Region IDs rarely change; do not ask for them again on every product visit.
const REGION_TTL = 60 * 1000
const regionIds = new Map<string, { id: string; expires: number }>()

async function readRegionId(market: string, deadline: number, lane: Lane, fresh = false) {
  const known = regionIds.get(market)
  if (!fresh && known && known.expires > Date.now()) return known.id
  const { regions } = await readCatalog("/store/regions", deadline, lane)
  if (!Array.isArray(regions)) return undefined
  const id = (regions as Region[]).find((entry) =>
    entry.countries?.some((country) => country.iso_2.toLowerCase() === market)
  )?.id
  if (id) regionIds.set(market, { id, expires: Date.now() + REGION_TTL })
  return id
}

function setCacheId(request: NextRequest, response: NextResponse) {
  if (!request.cookies.get("_medusa_cache_id")) {
    response.cookies.set("_medusa_cache_id", crypto.randomUUID(), {
      maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax",
      secure: process.env.NODE_ENV === "production", path: "/",
    })
  }
  return response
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

  // Same page for every such visitor: serve the cached copy. It is completed
  // before it is sent, so a missing product still answers with a real 404.
  if (isGuestPage(request.method, pathname, request.nextUrl.searchParams, (name) => !!request.cookies.get(name)?.value)) {
    const url = request.nextUrl.clone()
    url.pathname = guestPath(pathname, request.nextUrl.searchParams)
    return setCacheId(request, NextResponse.rewrite(url))
  }

  const lane: Lane = hasPersonalCookie(request) ? "shopper" : "public"

  // Check before Next starts streaming. Only an authoritative empty Store API
  // result means missing/unpublished; network, auth and backend errors are 503.
  if (segments[1] === "products" && segments.length === 3) {
    const deadline = Date.now() + BUDGET
    try {
      const reused = (regionIds.get(explicitMarket)?.expires ?? 0) > Date.now()
      const regionId = await readRegionId(explicitMarket, deadline, lane)
      if (!regionId) return unavailable()
      const find = (region_id: string) => readCatalog(`/store/products?${new URLSearchParams({
        region_id, handle: decodeURIComponent(segments[2]),
        limit: "1", fields: "id",
      })}`, deadline, lane)
      let result = await find(regionId)
      // Before calling a product missing, rule out a remembered region that has
      // since been replaced.
      if (reused && result.count === 0) {
        const current = await readRegionId(explicitMarket, deadline, lane, true)
        if (!current) return unavailable()
        if (current !== regionId) result = await find(current)
      }
      if (!Array.isArray(result.products) || typeof result.count !== "number") return unavailable()
      if (!result.products.length && result.count === 0) return missing()
      if (!result.products.length) return unavailable()
    } catch {
      return unavailable()
    }
  }

  return setCacheId(request, withLane(request, lane))
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|images|assets|png|svg|jpg|jpeg|gif|webp).*)",
  ],
}
