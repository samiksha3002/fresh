import { NextRequest, NextResponse } from "next/server"

// This branch is a read-only demo. Block server actions and every API mutation.
export function middleware(request: NextRequest) {
  if (!["GET", "HEAD"].includes(request.method)) {
    return new NextResponse("Read-only demonstration: writes and orders are disabled.", { status: 405, headers: { Allow: "GET, HEAD" } })
  }
  if (/^\/(us|gb|au)\/checkout\/?$/.test(request.nextUrl.pathname)) {
    const response = NextResponse.next()
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive")
    return response
  }
  const country = /^\/(us|gb|au)(?:\/|$)/.exec(request.nextUrl.pathname)?.[1] ?? "us"
  return NextResponse.redirect(new URL(`/${country}/checkout`, request.url))
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] }
