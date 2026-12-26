import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 })
  const type = request.headers.get("content-type") || ""
  if (!type.startsWith("application/json")) return NextResponse.json({ message: "JSON required." }, { status: 415 })
  try {
    if (Number(request.headers.get("content-length") || 0) > 12000) return NextResponse.json({ message: "Message too large." }, { status: 413 })
    // Read incrementally to enforce the limit even with chunked requests.
    const reader = request.body?.getReader()
    if (!reader) return NextResponse.json({ message: "Message required." }, { status: 400 })
    let length = 0, chunks: Uint8Array[] = []
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > 12000) { await reader.cancel(); return NextResponse.json({ message: "Message too large." }, { status: 413 }) }
      chunks.push(value)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    const backend = process.env.MEDUSA_BACKEND_URL || process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
    const key = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    if (!backend || !key) throw new Error("Unavailable")
    const response = await fetch(`${backend}/store/business-enquiries`, { method: "POST", headers: { "Content-Type": "application/json", "x-publishable-api-key": key }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000) })
    // Do not forward provider text or customer data from errors.
    const [status, message] = response.ok ? [201, "Your enquiry has been delivered to Kovea Touch."]
      : response.status === 400 ? [400, "Please check your name, email and message (at least 10 characters)."]
      : response.status === 429 ? [429, "Please wait a few minutes before sending another enquiry."]
      : [503, "Delivery could not be confirmed. Please email or phone Kovea Touch directly."]
    return NextResponse.json({ message }, { status: Number(status), headers: { "Cache-Control": "no-store" } })
  } catch { return NextResponse.json({ message: "Delivery could not be confirmed. Please email or phone Kovea Touch directly." }, { status: 503, headers: { "Cache-Control": "no-store" } }) }
}
