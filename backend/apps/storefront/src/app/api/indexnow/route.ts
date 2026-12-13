import {
  approvedChanges,
  authorizedIndexNow,
  limitedJson,
  submitApprovedChanges,
} from "@lib/util/indexnow"

export const runtime = "nodejs"
export async function POST(request: Request) {
  const reply = (status: number, body: object) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
  if (!authorizedIndexNow(request.headers.get("authorization")))
    return reply(401, { error: "Unauthorized" })
  if (process.env.INDEXNOW_ENABLED !== "true")
    return reply(503, { error: "IndexNow submissions disabled" })
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply(415, { error: "JSON required" })
  let changes
  try {
    changes = approvedChanges(await limitedJson(request))
  } catch {
    return reply(400, { error: "Invalid request" })
  }
  if (!changes)
    return reply(400, {
      error: "Explicitly approved public URL changes required",
    })
  try {
    const status = await submitApprovedChanges(changes)
    if (status === 429) return reply(429, { error: "Submission rate exceeded" })
    return reply(200, {
      submitted: changes.length,
      verificationPending: status === 202,
    })
  } catch {
    return reply(503, {
      error: "Public verification or submission unavailable",
    })
  }
}
