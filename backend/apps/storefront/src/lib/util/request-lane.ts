import { headers } from "next/headers"
import { isLane, LANE_HEADER, type Lane } from "./catalog-read"
import { isGuestRender } from "./guest-render"

/** Where the page now being rendered waits for catalogue reads, if anywhere. */
export async function requestLane(): Promise<Lane | undefined> {
  if (isGuestRender()) return "public"
  try {
    const lane = (await headers()).get(LANE_HEADER)
    return isLane(lane) ? lane : undefined
  } catch {
    return undefined
  }
}
